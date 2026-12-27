using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;
using Windows.Foundation;
using Windows.Media.Control;
using Windows.Storage.Streams;

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class DeviceEnumerator { }

[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDeviceEnumerator
{
    [PreserveSig] int EnumAudioEndpoints(int flow, int mask, out IntPtr devices);
    [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IDevice device);
}

[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IDevice
{
    [PreserveSig] int Activate(ref Guid id, int context, IntPtr args, [MarshalAs(UnmanagedType.IUnknown)] out object result);
}

[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IEndpointVolume
{
    [PreserveSig] int RegisterControlChangeNotify(IntPtr notify);
    [PreserveSig] int UnregisterControlChangeNotify(IntPtr notify);
    [PreserveSig] int GetChannelCount(out uint count);
    [PreserveSig] int SetMasterVolumeLevel(float db, IntPtr context);
    [PreserveSig] int SetMasterVolumeLevelScalar(float level, IntPtr context);
    [PreserveSig] int GetMasterVolumeLevel(out float db);
    [PreserveSig] int GetMasterVolumeLevelScalar(out float level);
    [PreserveSig] int SetChannelVolumeLevel(uint channel, float db, IntPtr context);
    [PreserveSig] int SetChannelVolumeLevelScalar(uint channel, float level, IntPtr context);
    [PreserveSig] int GetChannelVolumeLevel(uint channel, out float db);
    [PreserveSig] int GetChannelVolumeLevelScalar(uint channel, out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr context);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}

static class Helper
{
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string name);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);

    static readonly BlockingCollection<string> Commands = new BlockingCollection<string>();
    static GlobalSystemMediaTransportControlsSessionManager manager;
    static string lastMusic, lastVolume, lastFull, artKey, art;
    static int artTries;

    [MTAThread]
    static void Main()
    {
        Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true });
        // Tactless closing its end of the pipe is the only signal that it has gone, crashes included.
        new Thread(() =>
        {
            string line;
            while ((line = Console.ReadLine()) != null) Commands.Add(line);
            Environment.Exit(0);
        }) { IsBackground = true }.Start();

        while (true)
        {
            string command;
            if (Commands.TryTake(out command, 400)) Safely(() => Run(command));
            while (Commands.TryTake(out command)) { var next = command; Safely(() => Run(next)); }
            if (!Safely(ReadMusic)) { manager = null; Emit(ref lastMusic, "{\"t\":\"music\",\"none\":true}"); }
            if (!Safely(ReadVolume)) Emit(ref lastVolume, "{\"t\":\"volume\",\"none\":true}");
            Safely(ReadFull);
        }
    }

    static bool Safely(Action action)
    {
        try { action(); return true; }
        catch (Exception e) { Console.Error.WriteLine(e.Message); return false; }
    }

    // AsTask() would do this, but it only compiles with the Windows SDK installed.
    static T Wait<T>(IAsyncOperation<T> work)
    {
        for (var i = 0; work.Status == AsyncStatus.Started; i++)
        {
            if (i > 600) { work.Cancel(); throw new TimeoutException(); }
            Thread.Sleep(5);
        }
        return work.GetResults();
    }

    static GlobalSystemMediaTransportControlsSession Session()
    {
        if (manager == null) manager = Wait(GlobalSystemMediaTransportControlsSessionManager.RequestAsync());
        return manager.GetCurrentSession();
    }

    static void Run(string line)
    {
        var part = line.Split(' ');
        switch (part[0])
        {
            case "toggle": { var s = Session(); if (s != null) Wait(s.TryTogglePlayPauseAsync()); break; }
            case "next": { var s = Session(); if (s != null) Wait(s.TrySkipNextAsync()); break; }
            case "prev": { var s = Session(); if (s != null) Wait(s.TrySkipPreviousAsync()); break; }
            case "volume": Endpoint(v => v.SetMasterVolumeLevelScalar(int.Parse(part[1]) / 100f, IntPtr.Zero)); break;
            case "mute": Endpoint(v => v.SetMute(part[1] == "1", IntPtr.Zero)); break;
            case "places": Console.WriteLine("{\"t\":\"places\",\"drives\":[" + string.Join(",", Drives()) + "],\"apps\":[" + string.Join(",", Apps()) + "]}"); break;
            case "pin": Pin(new IntPtr(long.Parse(part[1]))); break;
        }
    }

    static IEnumerable<string> Drives()
    {
        foreach (var drive in DriveInfo.GetDrives())
            if (drive.DriveType == DriveType.Fixed && drive.IsReady) yield return Json(drive.Name);
    }

    static IEnumerable<string> Apps()
    {
        const string list = "Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall";
        foreach (var hive in new[] { RegistryHive.LocalMachine, RegistryHive.CurrentUser })
            foreach (var view in new[] { RegistryView.Registry64, RegistryView.Registry32 })
                using (var root = RegistryKey.OpenBaseKey(hive, view).OpenSubKey(list))
                {
                    if (root == null) continue;
                    foreach (var name in root.GetSubKeyNames())
                        using (var app = root.OpenSubKey(name))
                        {
                            if (app == null) continue;
                            var title = app.GetValue("DisplayName") as string;
                            if (!string.IsNullOrEmpty(title) && app.GetValue("UninstallString") != null) yield return Json(title);
                        }
                }
    }

    // Owned by the desktop window, so "Show desktop" does not hide it.
    static void Pin(IntPtr window)
    {
        SetWindowLongPtr(window, -8, FindWindow("Progman", null));
        SetWindowPos(window, new IntPtr(1), 0, 0, 0, 0, 0x0001 | 0x0002 | 0x0010);
    }

    static void ReadMusic()
    {
        var session = Session();
        if (session == null) { Emit(ref lastMusic, "{\"t\":\"music\",\"none\":true}"); return; }
        var info = session.GetPlaybackInfo();
        var media = Wait(session.TryGetMediaPropertiesAsync());
        var time = session.GetTimelineProperties();
        var playing = info.PlaybackStatus == GlobalSystemMediaTransportControlsSessionPlaybackStatus.Playing;

        var key = media.Title + "\n" + media.Artist;
        if (key != artKey) { artKey = key; art = null; artTries = 0; }
        if (art == null && artTries < 6) { artTries++; if (media.Thumbnail != null) Safely(() => art = ReadArt(media.Thumbnail)); }

        var length = (time.EndTime - time.StartTime).TotalSeconds;
        var at = (time.Position - time.StartTime).TotalSeconds;
        if (playing) at += (DateTimeOffset.Now - time.LastUpdatedTime).TotalSeconds;
        var progress = length > 0 ? (int)Math.Max(0, Math.Min(100, at / length * 100)) : 0;

        Emit(ref lastMusic, "{\"t\":\"music\",\"title\":" + Json(media.Title) + ",\"artist\":" + Json(media.Artist)
            + ",\"playing\":" + Json(playing) + ",\"progress\":" + progress
            + ",\"canNext\":" + Json(info.Controls.IsNextEnabled) + ",\"canPrev\":" + Json(info.Controls.IsPreviousEnabled)
            + ",\"art\":" + Json(art) + "}");
    }

    static string ReadArt(IRandomAccessStreamReference source)
    {
        using (var stream = Wait(source.OpenReadAsync()))
        {
            if (stream.Size == 0 || stream.Size > 3000000) return null;
            var bytes = new byte[stream.Size];
            using (var reader = new DataReader(stream.GetInputStreamAt(0)))
            {
                Wait(reader.LoadAsync((uint)bytes.Length));
                reader.ReadBytes(bytes);
            }
            var type = (stream.ContentType ?? "").Split(',')[0];
            if (!type.StartsWith("image/")) type = "image/png";
            return "data:" + type + ";base64," + Convert.ToBase64String(bytes);
        }
    }

    static void Endpoint(Action<IEndpointVolume> use)
    {
        var devices = (IDeviceEnumerator)new DeviceEnumerator();
        IDevice device;
        object found;
        var id = typeof(IEndpointVolume).GUID;
        if (devices.GetDefaultAudioEndpoint(0, 1, out device) != 0) throw new Exception("No speaker");
        Marshal.ThrowExceptionForHR(device.Activate(ref id, 23, IntPtr.Zero, out found));
        use((IEndpointVolume)found);
        Marshal.ReleaseComObject(found);
        Marshal.ReleaseComObject(device);
        Marshal.ReleaseComObject(devices);
    }

    static void ReadVolume()
    {
        Endpoint(v =>
        {
            float level;
            bool muted;
            v.GetMasterVolumeLevelScalar(out level);
            v.GetMute(out muted);
            Emit(ref lastVolume, "{\"t\":\"volume\",\"level\":" + (int)Math.Round(level * 100) + ",\"muted\":" + Json(muted) + "}");
        });
    }

    static void ReadFull()
    {
        int state;
        SHQueryUserNotificationState(out state);
        Emit(ref lastFull, "{\"t\":\"full\",\"on\":" + Json(state >= 2 && state <= 4) + "}");
    }

    static void Emit(ref string last, string line)
    {
        if (line == last) return;
        last = line;
        Console.WriteLine(line);
    }

    static string Json(bool value) { return value ? "true" : "false"; }

    static string Json(string value)
    {
        if (value == null) return "null";
        var text = new StringBuilder("\"");
        foreach (var c in value)
        {
            if (c == '"' || c == '\\') text.Append('\\').Append(c);
            else if (c < 32 || c == '\u2028' || c == '\u2029') text.Append("\\u").Append(((int)c).ToString("x4"));
            else text.Append(c);
        }
        return text.Append('"').ToString();
    }
}
