using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Management;
using System.Net.NetworkInformation;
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

class Running
{
    public long Id, Born, Time, Memory;
    public string Name;
}

static class Helper
{
    [DllImport("ntdll.dll")] static extern int NtQuerySystemInformation(int what, IntPtr data, int size, out int needed);
    [DllImport("user32.dll")] static extern bool EmptyClipboard();
    [DllImport("user32.dll")] static extern IntPtr SetClipboardData(uint format, IntPtr memory);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalAlloc(uint flags, UIntPtr size);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalFree(IntPtr memory);
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)] static extern uint DragQueryFile(IntPtr drop, uint index, StringBuilder name, uint size);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint extended, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr extra);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr window);
    [DllImport("shell32.dll")] static extern int SHQueryUserNotificationState(out int state);
    [DllImport("user32.dll")] static extern uint GetClipboardSequenceNumber();
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern uint RegisterClipboardFormat(string name);
    [DllImport("user32.dll")] static extern bool IsClipboardFormatAvailable(uint format);
    [DllImport("user32.dll")] static extern bool OpenClipboard(IntPtr owner);
    [DllImport("user32.dll")] static extern bool CloseClipboard();
    [DllImport("user32.dll")] static extern IntPtr GetClipboardData(uint format);
    [DllImport("kernel32.dll")] static extern IntPtr GlobalLock(IntPtr memory);
    [DllImport("kernel32.dll")] static extern bool GlobalUnlock(IntPtr memory);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr FindWindow(string cls, string name);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] static extern IntPtr SetWindowLongPtr(IntPtr window, int index, IntPtr value);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);

    static readonly BlockingCollection<string> Commands = new BlockingCollection<string>();
    static GlobalSystemMediaTransportControlsSessionManager manager;
    static string lastMusic, lastVolume, lastFull, artKey, art;
    static int artTries;
    static uint copies = GetClipboardSequenceNumber();
    static IntPtr before;
    const uint FILES = 15;
    const int MOST_FILES = 200;
    static volatile bool measuring, plugs;
    static string lastPorts, lastMixer;
    static volatile string watched;

    [MTAThread]
    static void Main()
    {
        Console.SetOut(new StreamWriter(Console.OpenStandardOutput(), new UTF8Encoding(false)) { AutoFlush = true });
        // Tactless closing its end of the pipe is the only signal that it has gone, crashes included.
        new Thread(() =>
        {
            string line;
            while ((line = Console.ReadLine()) != null)
            {
                // These two cannot wait for the main loop: the window in front changes meanwhile.
                if (line == "remember") { before = GetForegroundWindow(); Console.WriteLine("{\"t\":\"remembered\"}"); }
                else if (line == "paste") Safely(Paste);
                // Here and not in the main loop, so that a paste sent right after finds the files.
                else if (line.StartsWith("files ")) Safely(() => WriteFiles(Decode(line.Substring(6)).Split('\n')));
                else Commands.Add(line);
            }
            Safely(() => Power.Stay(0));
            Safely(Desk.Leave);
            Environment.Exit(0);
        }) { IsBackground = true }.Start();
        new Thread(Measure) { IsBackground = true }.Start();
        new Thread(() => Safely(Around.Watch)) { IsBackground = true }.Start();
        new Thread(() => Safely(Around.WatchDrags)) { IsBackground = true }.Start();
        new Thread(() => Safely(Hands.Run)) { IsBackground = true }.Start();
        new Thread(() => Safely(Power.Watch)) { IsBackground = true }.Start();
        new Thread(() => Safely(WatchLight)) { IsBackground = true }.Start();

        while (true)
        {
            string command;
            if (Commands.TryTake(out command, 400)) Safely(() => Run(command));
            while (Commands.TryTake(out command)) { var next = command; Safely(() => Run(next)); }
            if (!Safely(ReadMusic)) { manager = null; Emit(ref lastMusic, "{\"t\":\"music\",\"none\":true}"); }
            if (!Safely(ReadVolume)) Emit(ref lastVolume, "{\"t\":\"volume\",\"none\":true}");
            Safely(ReadFull);
            Safely(Desk.Follow);
            Safely(() => Emit(ref lastMixer, Desk.Mixer()));
            Safely(ReadCopies);
        }
    }

    static bool Safely(Action action)
    {
        try { action(); return true; }
        catch (Exception e) { Console.Error.WriteLine(e.Message); return false; }
    }

    // AsTask() would do this, but it only compiles with the Windows SDK installed.
    public static T Wait<T>(IAsyncOperation<T> work)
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
            case "lid": Power.Stay(int.Parse(part[1])); break;
            case "lid-was": Power.Repair(part[1].Split(',').Select(uint.Parse).ToArray()); break;
            case "wifi": Power.Walking = part[1] == "1"; break;
            case "lux": Power.Watching = part[1] == "1"; break;
            case "dark": Power.Dark(part[1] == "1"); break;
            case "face": Around.Look(int.Parse(part[1]), int.Parse(part[2]), Convert.FromBase64String(part[3])); break;
            case "hands": Hands.Set(part[1]); break;
            case "codes": Hands.Codes(Decode(part[1])); break;
            case "chord": Hands.Chord(part[1]); break;
            case "digit": Hands.Digit(Decode(part[1])); break;
            case "bright": Hands.Brightness(int.Parse(part[1])); break;
            case "self": Desk.Self = uint.Parse(part[1]); break;
            case "top": Desk.Top(); break;
            case "focus": Desk.Focus(part[1] == "1"); break;
            case "app-volume": Desk.SetVolume(Decode(part[1]), int.Parse(part[2])); break;
            case "find": Desk.Find(int.Parse(part[1])); break;
            case "end": Desk.Stop(int.Parse(part[1]), uint.Parse(part[2])); break;
            case "layout": Desk.Layout(); break;
            case "arrange": { var text = Decode(part[1]); new Thread(() => Safely(() => Desk.Arrange(text))) { IsBackground = true }.Start(); break; }
            case "read": { var path = Decode(part[1]); new Thread(() => Safely(() => Desk.ReadText(path))) { IsBackground = true }.Start(); break; }
            case "ports": plugs = part[1] == "1"; break;
            case "system": measuring = part[1] == "1"; break;
            case "watch": watched = part.Length > 1 && part[1] != "" ? Decode(part[1]) : null; break;
            case "apps": Console.WriteLine("{\"t\":\"apps\",\"list\":[" + string.Join(",", Open()) + "]}"); break;
            case "pin": Pin(new IntPtr(long.Parse(part[1]))); break;
        }
    }

    // Types Ctrl+V only when the remembered window is really in front, so it never lands elsewhere.
    static void Paste()
    {
        for (var i = 0; i < 60; i++)
        {
            Thread.Sleep(15);
            var held = false;
            foreach (var key in new[] { 0x10, 0x11, 0x12, 0x5B, 0x5C, 0x0D }) held |= GetAsyncKeyState(key) < 0;
            if (held) continue;
            if (GetForegroundWindow() != before) { SetForegroundWindow(before); continue; }
            keybd_event(0x11, 0, 0, UIntPtr.Zero);
            keybd_event(0x56, 0, 0, UIntPtr.Zero);
            keybd_event(0x56, 0, 2, UIntPtr.Zero);
            keybd_event(0x11, 0, 2, UIntPtr.Zero);
            return;
        }
    }

    static void ReadCopies()
    {
        var now = GetClipboardSequenceNumber();
        if (now == copies) return;
        copies = now;
        var secret = Secret();
        var files = new List<string>();
        if (!secret && IsClipboardFormatAvailable(FILES)) files = ReadFiles();
        Console.WriteLine("{\"t\":\"copied\",\"secret\":" + Json(secret) + ",\"files\":[" + string.Join(",", files.Select(Json)) + "]}");
    }

    static string Decode(string text) { return Encoding.UTF8.GetString(Convert.FromBase64String(text)); }

    static bool Clipboard(IntPtr owner)
    {
        for (var i = 0; i < 10; i++)
        {
            if (OpenClipboard(owner)) return true;
            Thread.Sleep(20);
        }
        return false;
    }

    static List<string> ReadFiles()
    {
        var files = new List<string>();
        if (!Clipboard(IntPtr.Zero)) return files;
        try
        {
            var drop = GetClipboardData(FILES);
            if (drop == IntPtr.Zero) return files;
            var count = Math.Min(MOST_FILES, DragQueryFile(drop, 0xFFFFFFFF, null, 0));
            for (uint i = 0; i < count; i++)
            {
                var name = new StringBuilder((int)DragQueryFile(drop, i, null, 0) + 1);
                DragQueryFile(drop, i, name, (uint)name.Capacity);
                files.Add(name.ToString());
            }
            return files;
        }
        finally { CloseClipboard(); }
    }

    static void WriteFiles(string[] files)
    {
        var names = Encoding.Unicode.GetBytes(string.Join("\0", files) + "\0\0");
        var drop = new byte[20 + names.Length];
        drop[0] = 20;
        drop[16] = 1;
        names.CopyTo(drop, 20);
        // Windows only takes data from a window. It must be gone before the next copy: that copy
        // would wait for an answer that never comes, since nothing here reads window messages.
        var owner = CreateWindowEx(0, "STATIC", null, 0, 0, 0, 0, 0, new IntPtr(-3), IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        try
        {
            if (!Clipboard(owner)) throw new Exception("The clipboard is busy");
            try
            {
                EmptyClipboard();
                Give(FILES, drop);
                Give(RegisterClipboardFormat("Preferred DropEffect"), new byte[] { 1, 0, 0, 0 });
            }
            finally { CloseClipboard(); }
        }
        finally { DestroyWindow(owner); }
    }

    static void Give(uint format, byte[] bytes)
    {
        var memory = GlobalAlloc(2, new UIntPtr((uint)bytes.Length));
        Marshal.Copy(bytes, 0, GlobalLock(memory), bytes.Length);
        GlobalUnlock(memory);
        if (SetClipboardData(format, memory) == IntPtr.Zero) GlobalFree(memory);
    }

    // Password managers mark what they copy with these, so that no history keeps it.
    static bool Secret()
    {
        if (IsClipboardFormatAvailable(RegisterClipboardFormat("ExcludeClipboardContentFromMonitorProcessing"))) return true;
        var allowed = RegisterClipboardFormat("CanIncludeInClipboardHistory");
        if (!IsClipboardFormatAvailable(allowed)) return false;
        if (!OpenClipboard(IntPtr.Zero)) return true;
        try
        {
            var memory = GetClipboardData(allowed);
            var value = memory == IntPtr.Zero ? IntPtr.Zero : GlobalLock(memory);
            if (value == IntPtr.Zero) return true;
            var secret = Marshal.ReadInt32(value) == 0;
            GlobalUnlock(memory);
            return secret;
        }
        finally { CloseClipboard(); }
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

    static void WatchLight()
    {
        using (var screens = new ManagementObjectSearcher("root\\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness"))
            foreach (var screen in screens.Get()) Light(screen["CurrentBrightness"]);
        var watcher = new ManagementEventWatcher("root\\WMI", "SELECT * FROM WmiMonitorBrightnessEvent");
        while (true) Light(watcher.WaitForNextEvent()["Brightness"]);
    }

    static void Light(object level) { Console.WriteLine("{\"t\":\"light\",\"level\":" + Convert.ToInt32(level) + "}"); }

    // The names, sizes and times of all programs in one call. Asking each one takes far longer.
    static List<Running> Programs()
    {
        for (var size = 1 << 20; ;)
        {
            var data = Marshal.AllocHGlobal(size);
            try
            {
                int needed;
                var result = NtQuerySystemInformation(5, data, size, out needed);
                if (result == unchecked((int)0xC0000004)) { size = needed + (1 << 16); continue; }
                if (result != 0) throw new Exception("No programs: " + result);
                var list = new List<Running>();
                for (var at = data; ;)
                {
                    var length = Marshal.ReadInt16(at, 56);
                    var name = length > 0 ? Marshal.PtrToStringUni(Marshal.ReadIntPtr(at, 64), length / 2) : "";
                    if (name.EndsWith(".exe", StringComparison.OrdinalIgnoreCase)) name = name.Substring(0, name.Length - 4);
                    list.Add(new Running
                    {
                        Id = Marshal.ReadInt64(at, 80),
                        Born = Marshal.ReadInt64(at, 32),
                        Time = Marshal.ReadInt64(at, 40) + Marshal.ReadInt64(at, 48),
                        Memory = Marshal.ReadInt64(at, 8),
                        Name = name
                    });
                    var next = Marshal.ReadInt32(at, 0);
                    if (next == 0) return list;
                    at = IntPtr.Add(at, next);
                }
            }
            finally { Marshal.FreeHGlobal(data); }
        }
    }

    static IEnumerable<string> Open()
    {
        var session = Process.GetCurrentProcess().SessionId;
        return Process.GetProcesses()
            .Where(app => app.SessionId == session)
            .Select(app => new { app.ProcessName, Title = app.MainWindowTitle, app.WorkingSet64 })
            .GroupBy(app => app.ProcessName)
            .Select(group => new { Name = group.Key, Title = group.Max(app => app.Title), Memory = group.Sum(app => app.WorkingSet64) })
            .OrderByDescending(app => app.Title != "").ThenByDescending(app => app.Memory)
            .Select(app => "{\"name\":" + Json(app.Name) + ",\"title\":" + Json(app.Title) + "}");
    }

    static void Measure()
    {
        Dictionary<string, long> times = null;
        Dictionary<string, CounterSample> engines = null;
        long traffic = 0;
        var clock = Stopwatch.StartNew();
        while (true)
        {
            Thread.Sleep(1500);
            if (plugs) Safely(() => Emit(ref lastPorts, Ports.Read()));
            var name = watched;
            if (!measuring) { times = null; engines = null; }
            if (!measuring && name == null) continue;
            Safely(() =>
            {
                var programs = Programs();
                if (name != null && !programs.Any(one => one.Name.Equals(name, StringComparison.OrdinalIgnoreCase)))
                {
                    if (watched == name) watched = null;
                    Console.WriteLine("{\"t\":\"ended\",\"name\":" + Json(name) + "}");
                }
                if (!measuring) return;

                var seconds = clock.Elapsed.TotalSeconds;
                clock.Restart();
                var before = times;
                var old = engines;
                var oldTraffic = traffic;
                times = programs.ToDictionary(one => one.Id + " " + one.Born, one => one.Time);
                engines = Engines();
                traffic = Traffic();
                if (before == null) return;

                var apps = programs.Where(one => one.Id > 4 && one.Name != "Memory Compression" && one.Name != "MemCompression").GroupBy(one => one.Name);
                var busy = apps.Select(app => new
                {
                    app.Key,
                    Time = app.Sum(one =>
                    {
                        long was;
                        return before.TryGetValue(one.Id + " " + one.Born, out was) ? one.Time - was : 0;
                    })
                }).OrderByDescending(app => app.Time).First();
                var big = apps.Select(app => new { app.Key, Memory = app.Sum(one => one.Memory) }).OrderByDescending(app => app.Memory).First();
                var share = (int)Math.Round(busy.Time / 1e5 / seconds / Environment.ProcessorCount);
                Console.WriteLine("{\"t\":\"system\",\"gpu\":" + (old == null || engines == null ? "null" : Graphics(old, engines).ToString())
                    + ",\"network\":" + (long)Math.Max(0, (traffic - oldTraffic) / seconds)
                    + ",\"busiest\":{\"name\":" + Json(busy.Key) + ",\"share\":" + Math.Min(100, share) + "}"
                    + ",\"biggest\":{\"name\":" + Json(big.Key) + ",\"size\":" + big.Memory + "}}");
            });
        }
    }

    static Dictionary<string, CounterSample> Engines()
    {
        try
        {
            var all = new PerformanceCounterCategory("GPU Engine").ReadCategory()["Utilization Percentage"];
            return all.Values.Cast<InstanceData>().ToDictionary(one => one.InstanceName, one => one.Sample);
        }
        catch (InvalidOperationException) { return null; }
    }

    // A graphics card has several engines. Like Task Manager, this is the one that works hardest.
    static int Graphics(Dictionary<string, CounterSample> old, Dictionary<string, CounterSample> now)
    {
        return now.Where(one => old.ContainsKey(one.Key))
            .GroupBy(one => one.Key.Substring(one.Key.IndexOf("luid")), one => CounterSample.Calculate(old[one.Key], one.Value))
            .Select(engine => (int)Math.Min(100, Math.Round(engine.Sum())))
            .DefaultIfEmpty(0).Max();
    }

    static long Traffic()
    {
        return NetworkInterface.GetAllNetworkInterfaces()
            .Where(one => one.OperationalStatus == OperationalStatus.Up && one.NetworkInterfaceType != NetworkInterfaceType.Loopback)
            .Select(one => one.GetIPStatistics())
            .Select(one => one.BytesReceived + one.BytesSent)
            .DefaultIfEmpty(0).Max();
    }

    static void Emit(ref string last, string line)
    {
        if (line == last) return;
        last = line;
        Console.WriteLine(line);
    }

    public static string Json(bool value) { return value ? "true" : "false"; }

    public static string Json(string value)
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
