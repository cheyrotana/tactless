using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Microsoft.Win32;
using Windows.Graphics.Imaging;
using Windows.Media.FaceAnalysis;
using Windows.Storage.Streams;

static class Around
{
    [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct Key { public Guid Group; public uint Id; }
    [StructLayout(LayoutKind.Sequential)] struct Device { public int Size; public Guid Class; public uint Instance; public IntPtr Reserved; }

    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point at);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern IntPtr SetupDiGetClassDevs(IntPtr cls, string enumerator, IntPtr parent, uint flags);
    [DllImport("setupapi.dll")] static extern bool SetupDiEnumDeviceInfo(IntPtr set, uint index, ref Device device);
    [DllImport("setupapi.dll")] static extern bool SetupDiDestroyDeviceInfoList(IntPtr set);
    [DllImport("setupapi.dll", CharSet = CharSet.Unicode)] static extern bool SetupDiGetDevicePropertyW(IntPtr set, ref Device device, ref Key key, out uint type, byte[] data, int size, out int needed, uint flags);

    static Key battery = new Key { Group = new Guid("104EA319-6EE2-4701-BD47-8DDBF425BBE5"), Id = 2 };
    static Key connected = new Key { Group = new Guid("83DA6326-97A6-4088-9453-A1923F573B29"), Id = 15 };
    static Key friendly = new Key { Group = new Guid("A45C254E-DF1C-4EFD-8020-67D146A850E0"), Id = 14 };
    static string lastMic, lastBluetooth;
    static FaceDetector detector;

    public static void WatchDrags()
    {
        var from = new Point();
        bool held = false, told = false;
        while (true)
        {
            Thread.Sleep(50);
            var down = GetAsyncKeyState(1) < 0;
            Point at;
            GetCursorPos(out at);
            if (down && !held) from = at;
            if (down && !told && Math.Abs(at.X - from.X) + Math.Abs(at.Y - from.Y) > 24)
            {
                told = true;
                Console.WriteLine("{\"t\":\"drag\",\"on\":true,\"x\":" + from.X + ",\"y\":" + from.Y + "}");
            }
            if (!down && told)
            {
                told = false;
                Console.WriteLine("{\"t\":\"drag\",\"on\":false,\"x\":0,\"y\":0}");
            }
            held = down;
        }
    }

    public static void Watch()
    {
        for (var i = 0; ; i++)
        {
            try
            {
                Emit(ref lastMic, "{\"t\":\"mic\",\"app\":" + Microphone() + "}");
                if (i % 5 == 0) Emit(ref lastBluetooth, "{\"t\":\"bluetooth\",\"list\":[" + string.Join(",", Bluetooth()) + "]}");
            }
            catch (Exception e) { Console.Error.WriteLine(e.Message); }
            Thread.Sleep(1500);
        }
    }

    static void Emit(ref string last, string line)
    {
        if (line == last) return;
        last = line;
        Console.WriteLine(line);
    }

    static bool Live(RegistryKey key)
    {
        var start = key.GetValue("LastUsedTimeStart");
        var stop = key.GetValue("LastUsedTimeStop");
        return start is long && stop is long && (long)start != 0 && (long)stop == 0;
    }

    static string Microphone()
    {
        using (var root = Registry.CurrentUser.OpenSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone"))
        {
            if (root == null) return "null";
            using (var plain = root.OpenSubKey("NonPackaged"))
                if (plain != null)
                    foreach (var name in plain.GetSubKeyNames())
                        using (var key = plain.OpenSubKey(name))
                        {
                            var app = Path.GetFileNameWithoutExtension(name.Replace('#', '\\'));
                            if (!Live(key) || app.ToLowerInvariant() == "electron" || app.ToLowerInvariant() == "tactless") continue;
                            // An app that crashed never says that it stopped.
                            if (Process.GetProcessesByName(app).Length > 0) return Helper.Json(app);
                        }
            foreach (var name in root.GetSubKeyNames().Where(name => name != "NonPackaged"))
                using (var key = root.OpenSubKey(name))
                    if (Live(key)) return Helper.Json(name.Split('_')[0].Split('.').Last());
        }
        return "null";
    }

    static byte[] Read(IntPtr set, ref Device device, ref Key key)
    {
        uint type;
        int needed;
        var data = new byte[512];
        return SetupDiGetDevicePropertyW(set, ref device, ref key, out type, data, data.Length, out needed, 0) ? data.Take(needed).ToArray() : null;
    }

    static IEnumerable<string> Bluetooth()
    {
        var found = new SortedDictionary<string, int>();
        foreach (var kind in new[] { "BTHENUM", "BTHLE", "BTHLEDEVICE" })
        {
            var set = SetupDiGetClassDevs(IntPtr.Zero, kind, IntPtr.Zero, 0x6);
            if (set == new IntPtr(-1)) continue;
            try
            {
                var device = new Device { Size = Marshal.SizeOf(typeof(Device)) };
                for (uint i = 0; SetupDiEnumDeviceInfo(set, i, ref device); i++)
                {
                    var level = Read(set, ref device, ref battery);
                    if (level == null || level.Length < 1 || level[0] > 100) continue;
                    var here = Read(set, ref device, ref connected);
                    if (here != null && here.Length > 0 && here[0] == 0) continue;
                    var name = Read(set, ref device, ref friendly);
                    if (name == null) continue;
                    found[Encoding.Unicode.GetString(name).TrimEnd('\0').Replace(" Hands-Free AG", "").Replace(" Hands-Free", "")] = level[0];
                }
            }
            finally { SetupDiDestroyDeviceInfoList(set); }
        }
        return found.Select(one => "{\"name\":" + Helper.Json(one.Key) + ",\"level\":" + one.Value + "}");
    }

    /** One small grey picture, which is looked at and then forgotten. */
    public static void Look(int width, int height, byte[] grey)
    {
        if (detector == null) detector = Helper.Wait(FaceDetector.CreateAsync());
        var writer = new DataWriter();
        writer.WriteBytes(grey);
        using (var picture = SoftwareBitmap.CreateCopyFromBuffer(writer.DetachBuffer(), BitmapPixelFormat.Gray8, width, height))
            Console.WriteLine("{\"t\":\"faces\",\"count\":" + Helper.Wait(detector.DetectFacesAsync(picture)).Count + "}");
    }
}
