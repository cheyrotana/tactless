using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;
using Windows.Storage.Streams;

[ComImport, Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISessionManager
{
    [PreserveSig] int GetAudioSessionControl(IntPtr session, int flags, out IntPtr control);
    [PreserveSig] int GetSimpleAudioVolume(IntPtr session, int flags, out IntPtr volume);
    [PreserveSig] int GetSessionEnumerator(out ISessionList sessions);
}

[ComImport, Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISessionList
{
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);
}

[ComImport, Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISession
{
    [PreserveSig] int GetState(out int state);
    [PreserveSig] int GetDisplayName(out IntPtr name);
    [PreserveSig] int SetDisplayName(IntPtr name, IntPtr context);
    [PreserveSig] int GetIconPath(out IntPtr path);
    [PreserveSig] int SetIconPath(IntPtr path, IntPtr context);
    [PreserveSig] int GetGroupingParam(out Guid group);
    [PreserveSig] int SetGroupingParam(IntPtr group, IntPtr context);
    [PreserveSig] int RegisterAudioSessionNotification(IntPtr events);
    [PreserveSig] int UnregisterAudioSessionNotification(IntPtr events);
    [PreserveSig] int GetSessionIdentifier(out IntPtr id);
    [PreserveSig] int GetSessionInstanceIdentifier(out IntPtr id);
    [PreserveSig] int GetProcessId(out uint id);
    [PreserveSig] int IsSystemSoundsSession();
}

[ComImport, Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface ISessionVolume
{
    [PreserveSig] int SetMasterVolume(float level, IntPtr context);
    [PreserveSig] int GetMasterVolume(out float level);
    [PreserveSig] int SetMute([MarshalAs(UnmanagedType.Bool)] bool mute, IntPtr context);
    [PreserveSig] int GetMute([MarshalAs(UnmanagedType.Bool)] out bool mute);
}

static class Desk
{
    delegate bool EachWindow(IntPtr window, IntPtr extra);

    [StructLayout(LayoutKind.Sequential)] struct Rect { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)]
    struct Placement
    {
        public int Size, Flags, Show, MinX, MinY, MaxX, MaxY;
        public Rect Normal;
    }

    [DllImport("user32.dll")] static extern bool EnumWindows(EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool EnumChildWindows(IntPtr window, EachWindow each, IntPtr extra);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window, uint which);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr window, StringBuilder text, int size);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, out uint process);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] static extern IntPtr GetWindowLongPtr(IntPtr window, int index);
    [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window, int how);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window, IntPtr after, int x, int y, int w, int h, uint flags);
    [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr window, ref Placement placement);
    [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr window, ref Placement placement);
    [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr window, int what, out int value, int size);
    [DllImport("kernel32.dll")] static extern IntPtr OpenProcess(uint access, bool inherit, uint id);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern bool QueryFullProcessImageName(IntPtr process, int flags, StringBuilder name, ref int size);
    [DllImport("iphlpapi.dll")] static extern uint GetExtendedTcpTable(IntPtr table, ref int size, bool sorted, int family, int what, int reserved);

    const long TOOL = 0x80, TOPMOST = 0x8;
    const uint STAY = 0x0001 | 0x0002 | 0x0010;
    static readonly HashSet<IntPtr> Raised = new HashSet<IntPtr>();
    static readonly List<IntPtr> Hidden = new List<IntPtr>();
    static readonly Dictionary<IntPtr, uint> Framed = new Dictionary<IntPtr, uint>();
    static HashSet<string> Kept = new HashSet<string>();
    static readonly object Gate = new object();
    static IntPtr front;
    static string lastFront;
    public static uint Self;

    static string PathOf(uint id)
    {
        var process = OpenProcess(0x1000, false, id);
        if (process == IntPtr.Zero) return "";
        try
        {
            var name = new StringBuilder(1024);
            var size = name.Capacity;
            return QueryFullProcessImageName(process, 0, name, ref size) ? name.ToString() : "";
        }
        finally { CloseHandle(process); }
    }

    static string NameOf(uint id) { return Path.GetFileNameWithoutExtension(PathOf(id)); }

    static uint ProcessOf(IntPtr window)
    {
        uint id;
        GetWindowThreadProcessId(window, out id);
        return id;
    }

    static string TitleOf(IntPtr window)
    {
        var text = new StringBuilder(300);
        GetWindowText(window, text, text.Capacity);
        return text.ToString();
    }

    static bool IsOnTop(IntPtr window) { return ((long)GetWindowLongPtr(window, -20) & TOPMOST) != 0; }

    static bool IsReal(IntPtr window)
    {
        int cloaked;
        return IsWindowVisible(window) && GetWindow(window, 4) == IntPtr.Zero
            && ((long)GetWindowLongPtr(window, -20) & TOOL) == 0
            && !(DwmGetWindowAttribute(window, 14, out cloaked, 4) == 0 && cloaked != 0)
            && TitleOf(window) != "" && TitleOf(window) != "Program Manager" && ProcessOf(window) != Self;
    }

    static List<IntPtr> Windows()
    {
        var list = new List<IntPtr>();
        EnumWindows((window, extra) => { if (IsReal(window)) list.Add(window); return true; }, IntPtr.Zero);
        return list;
    }

    /** Remembers the last window in front that is not Tactless, since pressing a block brings Tactless to the front. */
    public static void Follow()
    {
        var now = GetForegroundWindow();
        if (now != IntPtr.Zero && IsReal(now)) front = now;
        if (!IsWindow(front)) front = IntPtr.Zero;
        lock (Gate)
        {
            Raised.RemoveWhere(window => !IsWindow(window));
            foreach (var window in Framed.Keys.Where(window => !IsWindow(window)).ToList()) Framed.Remove(window);
        }
        var line = "{\"t\":\"front\",\"app\":" + (front == IntPtr.Zero ? "null" : Helper.Json(NameOf(ProcessOf(front))))
            + ",\"top\":" + Helper.Json(front != IntPtr.Zero && IsOnTop(front))
            + ",\"raised\":" + Raised.Count + ",\"hidden\":" + Hidden.Count + "}";
        if (line == lastFront) return;
        lastFront = line;
        Console.WriteLine(line);
    }

    static bool Raise(IntPtr window, bool on)
    {
        SetWindowPos(window, new IntPtr(on ? -1 : -2), 0, 0, 0, 0, STAY);
        return IsOnTop(window) == on;
    }

    public static void Top()
    {
        lock (Gate)
        {
            if (front == IntPtr.Zero) return;
            var on = !IsOnTop(front);
            if (!Raise(front, on)) Console.WriteLine("{\"t\":\"refused\",\"what\":\"top\"}");
            else if (on) Raised.Add(front);
            else Raised.Remove(front);
        }
    }

    /** Store apps all share one frame, so the app is looked up inside it. It is only in there while the window is open. */
    static uint AppIn(IntPtr window)
    {
        var frame = ProcessOf(window);
        if (!NameOf(frame).Equals("ApplicationFrameHost", StringComparison.OrdinalIgnoreCase)) return frame;
        uint inside;
        if (Framed.TryGetValue(window, out inside)) return inside;
        EnumChildWindows(window, (child, extra) => { inside = ProcessOf(child); return inside == frame; }, IntPtr.Zero);
        if (inside == 0 || inside == frame) return frame;
        return Framed[window] = inside;
    }

    static string AppOf(IntPtr window) { return NameOf(AppIn(window)); }

    static string FullName(uint id)
    {
        try
        {
            var name = FileVersionInfo.GetVersionInfo(PathOf(id)).FileDescription;
            if (!string.IsNullOrWhiteSpace(name)) return name.Trim();
        }
        catch (Exception e) { Console.Error.WriteLine(e.Message); }
        return NameOf(id);
    }

    public static void Open()
    {
        List<uint> apps;
        lock (Gate) apps = Windows().Select(AppIn).Distinct().ToList();
        var list = apps.Select(id => new { Name = NameOf(id), Id = id })
            .Where(app => app.Name != "" && app.Name != "ApplicationFrameHost").GroupBy(app => app.Name).Select(group => group.First())
            .Select(app => "{\"name\":" + Helper.Json(app.Name) + ",\"title\":" + Helper.Json(FullName(app.Id)) + "}");
        Console.WriteLine("{\"t\":\"windows\",\"list\":[" + string.Join(",", list) + "]}");
    }

    /** The apps that stay when the rest is hidden. Without any, it is the window in front. */
    public static void Keep(string names)
    {
        lock (Gate)
        {
            Kept = new HashSet<string>(names.Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries), StringComparer.OrdinalIgnoreCase);
            if (Hidden.Count > 0) HideOthers();
        }
    }

    static void HideOthers()
    {
        var windows = Windows();
        var chosen = windows.Where(window => Kept.Contains(AppOf(window))).ToList();
        if (chosen.Count == 0 && front == IntPtr.Zero) return;
        Func<IntPtr, bool> stays = window => chosen.Count > 0 ? chosen.Contains(window) : window == front;
        for (var i = Hidden.Count - 1; i >= 0; i--)
        {
            if (!stays(Hidden[i])) continue;
            ShowWindowAsync(Hidden[i], 4);
            Hidden.RemoveAt(i);
        }
        foreach (var app in chosen.GroupBy(AppOf).Where(app => app.All(IsIconic))) ShowWindowAsync(app.First(), 4);
        foreach (var window in windows.Where(window => !stays(window) && !IsIconic(window) && !Hidden.Contains(window)))
            if (ShowWindowAsync(window, 7)) Hidden.Add(window);
    }

    public static void Focus(bool on)
    {
        lock (Gate)
        {
            if (on) { if (Hidden.Count == 0) HideOthers(); return; }
            // From the back to the front, so that they end up in the order they were in.
            for (var i = Hidden.Count - 1; i >= 0; i--)
                if (IsWindow(Hidden[i]) && IsIconic(Hidden[i])) ShowWindowAsync(Hidden[i], 4);
            Hidden.Clear();
        }
    }

    public static void Leave()
    {
        Focus(false);
        lock (Gate) foreach (var window in Raised) Raise(window, false);
    }

    static void Sessions(Action<string, int, ISessionVolume> each)
    {
        IDevice device;
        if (((IDeviceEnumerator)new DeviceEnumerator()).GetDefaultAudioEndpoint(0, 1, out device) != 0) return;
        var id = typeof(ISessionManager).GUID;
        object manager;
        ISessionList sessions;
        int count;
        if (device.Activate(ref id, 23, IntPtr.Zero, out manager) != 0) return;
        if (((ISessionManager)manager).GetSessionEnumerator(out sessions) != 0 || sessions.GetCount(out count) != 0) return;
        for (var i = 0; i < count; i++)
        {
            object one;
            int state;
            uint process;
            if (sessions.GetSession(i, out one) != 0) continue;
            var session = (ISession)one;
            if (session.IsSystemSoundsSession() == 0 || session.GetState(out state) != 0 || state == 2) continue;
            if (session.GetProcessId(out process) != 0 || process == Self) continue;
            var name = NameOf(process);
            if (name != "") each(name, state, (ISessionVolume)one);
        }
    }

    public static string Mixer()
    {
        var apps = new SortedDictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        var playing = new HashSet<string>();
        Sessions((name, state, volume) =>
        {
            float level;
            bool muted;
            if (state == 1) playing.Add(name);
            if (apps.ContainsKey(name) || volume.GetMasterVolume(out level) != 0 || volume.GetMute(out muted) != 0) return;
            apps[name] = "\"level\":" + Math.Round(level * 100) + ",\"muted\":" + Helper.Json(muted);
        });
        return "{\"t\":\"mixer\",\"apps\":[" + string.Join(",", apps.Select(app =>
            "{\"name\":" + Helper.Json(app.Key) + "," + app.Value + ",\"playing\":" + Helper.Json(playing.Contains(app.Key)) + "}")) + "]}";
    }

    public static void SetVolume(string app, int level)
    {
        Sessions((name, state, volume) =>
        {
            if (!name.Equals(app, StringComparison.OrdinalIgnoreCase)) return;
            volume.SetMasterVolume(Math.Max(0, Math.Min(100, level)) / 100f, IntPtr.Zero);
            volume.SetMute(level == 0, IntPtr.Zero);
        });
    }

    static List<KeyValuePair<int, uint>> Listening()
    {
        var found = new List<KeyValuePair<int, uint>>();
        foreach (var family in new[] { 2, 23 })
        {
            var size = 0;
            GetExtendedTcpTable(IntPtr.Zero, ref size, false, family, 3, 0);
            var table = Marshal.AllocHGlobal(size + 4096);
            size += 4096;
            try
            {
                if (GetExtendedTcpTable(table, ref size, false, family, 3, 0) != 0) continue;
                var row = family == 2 ? 24 : 56;
                for (var i = 0; i < Marshal.ReadInt32(table); i++)
                {
                    var at = 4 + i * row;
                    var port = Marshal.ReadInt32(table, at + (family == 2 ? 8 : 20));
                    found.Add(new KeyValuePair<int, uint>((port & 0xFF) << 8 | port >> 8 & 0xFF, (uint)Marshal.ReadInt32(table, at + (family == 2 ? 20 : 52))));
                }
            }
            finally { Marshal.FreeHGlobal(table); }
        }
        return found.Distinct().ToList();
    }

    public static void Find(int port)
    {
        var owners = Listening().Where(one => one.Key == port).Select(one => one.Value).ToList();
        var id = owners.Count > 0 ? owners[0] : 0;
        var name = id == 0 ? "" : id == 4 ? "Windows" : NameOf(id);
        // The path of a service is not readable, but its name is.
        if (id != 0 && name == "") using (var process = Process.GetProcessById((int)id)) name = process.ProcessName;
        Console.WriteLine("{\"t\":\"owner\",\"port\":" + port + ",\"id\":" + id + ",\"name\":" + Helper.Json(name) + "}");
    }

    /** Asks for the port and the program, so that a program that has changed in the meantime is left alone. */
    public static void Stop(int port, uint id)
    {
        if (id > 4 && id != Self && Listening().Contains(new KeyValuePair<int, uint>(port, id)))
            try { using (var process = Process.GetProcessById((int)id)) { process.Kill(); process.WaitForExit(2000); } }
            catch (Exception) { Console.WriteLine("{\"t\":\"refused\",\"what\":\"stop\"}"); }
        Find(port);
    }

    static Placement PlaceOf(IntPtr window)
    {
        var place = new Placement { Size = Marshal.SizeOf(typeof(Placement)) };
        GetWindowPlacement(window, ref place);
        return place;
    }

    /** Which programs are open, and where. Store apps have no file of their own to start, so they are left out. */
    public static void Layout()
    {
        var list = new List<string>();
        foreach (var window in Windows().Where(window => !IsIconic(window)))
        {
            var path = PathOf(ProcessOf(window));
            if (path == "" || path.EndsWith("\\ApplicationFrameHost.exe", StringComparison.OrdinalIgnoreCase) || path.IndexOf("\\WindowsApps\\", StringComparison.OrdinalIgnoreCase) >= 0) continue;
            var place = PlaceOf(window);
            var r = place.Normal;
            list.Add("{\"path\":" + Helper.Json(path) + ",\"name\":" + Helper.Json(Path.GetFileNameWithoutExtension(path)) + ",\"place\":[" + r.Left + "," + r.Top + "," + r.Right + "," + r.Bottom + "," + (place.Show == 3 ? 1 : 0) + "]}");
        }
        Console.WriteLine("{\"t\":\"layout\",\"list\":[" + string.Join(",", list) + "]}");
    }

    /** Each line is a path and five numbers, with tabs between them. */
    public static void Arrange(string text)
    {
        var used = new HashSet<IntPtr>();
        var waiting = new List<string[]>();
        Func<string[], bool> put = part =>
        {
            var window = Windows().FirstOrDefault(one => !used.Contains(one) && PathOf(ProcessOf(one)).Equals(part[0], StringComparison.OrdinalIgnoreCase));
            if (window == IntPtr.Zero) return false;
            used.Add(window);
            var place = PlaceOf(window);
            place.Normal = new Rect { Left = int.Parse(part[1]), Top = int.Parse(part[2]), Right = int.Parse(part[3]), Bottom = int.Parse(part[4]) };
            place.Show = 1;
            SetWindowPlacement(window, ref place);
            if (part[5] == "1") ShowWindowAsync(window, 3);
            return true;
        };
        foreach (var part in text.Split('\n').Select(line => line.Split('\t')).Where(part => part.Length == 6))
        {
            if (put(part)) continue;
            if (!File.Exists(part[0])) continue;
            try { Process.Start(new ProcessStartInfo(part[0]) { UseShellExecute = true, WorkingDirectory = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile) }); }
            catch (Exception) { continue; }
            waiting.Add(part);
        }
        for (var i = 0; i < 60 && waiting.Count > 0; i++)
        {
            Thread.Sleep(250);
            waiting.RemoveAll(part => put(part));
        }
    }

    public static void ReadText(string path)
    {
        var text = "";
        try
        {
            var stream = new InMemoryRandomAccessStream();
            var writer = new DataWriter(stream);
            writer.WriteBytes(File.ReadAllBytes(path));
            Helper.Wait(writer.StoreAsync());
            stream.Seek(0);
            var decoder = Helper.Wait(BitmapDecoder.CreateAsync(stream));
            var picture = Helper.Wait(decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8, BitmapAlphaMode.Premultiplied));
            var engine = OcrEngine.TryCreateFromUserProfileLanguages();
            if (engine != null) text = string.Join("\n", Helper.Wait(engine.RecognizeAsync(picture)).Lines.Select(line => line.Text));
        }
        finally { Console.WriteLine("{\"t\":\"read\",\"text\":" + Helper.Json(text) + "}"); }
    }
}
