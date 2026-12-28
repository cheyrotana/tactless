using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Diagnostics;
using System.Globalization;
using System.Linq;
using System.Management;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

static class Hands
{
    delegate IntPtr Hook(int code, IntPtr message, IntPtr data);
    delegate IntPtr WindowProc(IntPtr window, uint message, IntPtr w, IntPtr l);

    [StructLayout(LayoutKind.Sequential)] struct Point { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] struct MouseData { public Point At; public uint Extra, Flags, Time; public IntPtr Info; }
    [StructLayout(LayoutKind.Sequential)] struct KeyData { public uint Key, Scan, Flags, Time; public IntPtr Info; }
    [StructLayout(LayoutKind.Sequential)] struct Message { public IntPtr Window; public uint Id; public IntPtr W, L; public uint Time; public Point At; }
    [StructLayout(LayoutKind.Sequential)] struct Listen { public ushort Page, Usage; public uint Flags; public IntPtr Window; }
    [StructLayout(LayoutKind.Sequential)] struct RawHeader { public uint Type, Size; public IntPtr Device, W; }
    [StructLayout(LayoutKind.Sequential)] struct RawDevice { public IntPtr Device; public uint Type; }
    [StructLayout(LayoutKind.Sequential)] struct Monitor { public int Size; public int Left, Top, Right, Bottom; public int WorkLeft, WorkTop, WorkRight, WorkBottom; public uint Flags; }
    [StructLayout(LayoutKind.Sequential)] struct MouseInput { public uint Type; public int X, Y; public uint Extra, Flags, Time; public IntPtr Info; }
    [StructLayout(LayoutKind.Sequential)] struct Input { public uint Type; public ushort Key, Scan; public uint Flags, Time; public IntPtr Info; public long Padding; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct WindowClass
    {
        public uint Style; public WindowProc Proc; public int A, B; public IntPtr Instance, Icon, Cursor, Brush;
        public string Menu, Name;
    }

    [DllImport("user32.dll")] static extern IntPtr SetWindowsHookEx(int what, Hook hook, IntPtr module, uint thread);
    [DllImport("user32.dll")] static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("user32.dll")] static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr message, IntPtr data);
    [DllImport("user32.dll")] static extern int GetMessage(out Message message, IntPtr window, uint first, uint last);
    [DllImport("user32.dll")] static extern IntPtr DispatchMessage(ref Message message);
    [DllImport("user32.dll")] static extern bool PostMessage(IntPtr window, uint message, IntPtr w, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern ushort RegisterClass(ref WindowClass cls);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr CreateWindowEx(uint extended, string cls, string name, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr extra);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr DefWindowProc(IntPtr window, uint message, IntPtr w, IntPtr l);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] static extern IntPtr GetModuleHandle(string name);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point at);
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point at, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref Monitor info);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, Input[] inputs, int size);
    [DllImport("user32.dll", EntryPoint = "SendInput")] static extern uint SendMouse(uint count, MouseInput[] inputs, int size);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern short GetKeyState(int key);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, IntPtr process);
    [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint thread);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ToUnicodeEx(uint key, uint scan, byte[] keys, StringBuilder text, int size, uint flags, IntPtr layout);
    [DllImport("user32.dll")] static extern bool RegisterRawInputDevices(Listen[] devices, uint count, uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr input, uint what, IntPtr data, ref uint size, uint header);
    [DllImport("user32.dll")] static extern uint GetRawInputDeviceList([Out] RawDevice[] list, ref uint count, uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputDeviceInfo(IntPtr device, uint what, IntPtr data, ref uint size);
    [DllImport("hid.dll")] static extern int HidP_GetCaps(IntPtr parsed, IntPtr caps);
    [DllImport("hid.dll")] static extern int HidP_GetValueCaps(int type, IntPtr caps, ref ushort count, IntPtr parsed);
    [DllImport("hid.dll")] static extern int HidP_GetUsageValue(int type, ushort page, ushort link, ushort usage, out int value, IntPtr parsed, IntPtr report, uint length);
    [DllImport("hid.dll")] static extern int HidP_GetUsages(int type, ushort page, ushort link, [Out] ushort[] usages, ref uint count, IntPtr parsed, IntPtr report, uint length);

    class Finger { public ushort Link; public int MinX, MaxX, MinY, MaxY; }
    class Pad { public IntPtr Parsed; public List<Finger> Fingers = new List<Finger>(); }

    const uint REFRESH = 0x8001;
    const int PAD_KEY = 0xA5, DRAW_KEY = 0xA3, ESCAPE = 0x1B, NOTHING = 0xE8;
    /** Marks what this helper types, so that it never answers itself. */
    static readonly IntPtr Ours = new IntPtr(0x7AC71E55);
    static readonly BlockingCollection<string> Said = new BlockingCollection<string>();
    static readonly Dictionary<IntPtr, Pad> Pads = new Dictionary<IntPtr, Pad>();
    static readonly Hook OnMouse = Mouse, OnKey = Key;
    static readonly WindowProc OnMessage = Receive;
    static readonly HashSet<uint> Down = new HashSet<uint>();
    static readonly StringBuilder Typed = new StringBuilder();
    static readonly Stopwatch Clock = Stopwatch.StartNew();
    static volatile HashSet<string> on = new HashSet<string>();
    static volatile Dictionary<string, string> codes = new Dictionary<string, string>();
    static IntPtr window, mouseHook, keyHook;
    static string held;
    static uint heldButton;
    static bool used, fingerDown;
    static double sumX, sumY;
    static long lastTouch = -1000, lastMove, lastEdge;

    static bool Has(string tool) { return on.Contains(tool); }

    static void Say(string line) { Said.Add(line); }

    public static void Set(string tools)
    {
        on = new HashSet<string>(tools.Split(new[] { ',' }, StringSplitOptions.RemoveEmptyEntries));
        PostMessage(window, REFRESH, IntPtr.Zero, IntPtr.Zero);
    }

    /** Each line is a code and its text, with a tab between them. A new line in the text is written as \n. */
    public static void Codes(string text)
    {
        codes = text.Split('\n').Select(line => line.Split('\t')).Where(part => part.Length == 2 && part[0] != "")
            .GroupBy(part => part[0]).ToDictionary(group => group.Key, group => group.First()[1].Replace("\\n", "\n"));
    }

    public static void Run()
    {
        new Thread(() => { foreach (var line in Said.GetConsumingEnumerable()) Console.WriteLine(line); }) { IsBackground = true }.Start();
        var cls = new WindowClass { Proc = OnMessage, Instance = GetModuleHandle(null), Name = "TactlessHands" };
        RegisterClass(ref cls);
        window = CreateWindowEx(0, cls.Name, "", 0, 0, 0, 0, 0, new IntPtr(-3), IntPtr.Zero, cls.Instance, IntPtr.Zero);
        FindPads();
        Say("{\"t\":\"touchpad\",\"has\":" + Helper.Json(Pads.Count > 0) + "}");
        Refresh();
        Message message;
        while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0) DispatchMessage(ref message);
    }

    static void Refresh()
    {
        var mouse = Has("pad") || Has("shapes") || Has("wheel") || Has("edge") || Has("numpad");
        var keys = Has("pad") || Has("shapes") || Has("codes") || Has("sounds") || Has("numpad");
        var touch = Pads.Count > 0 && (Has("pad") || Has("shapes") || Has("numpad"));
        if (mouse && mouseHook == IntPtr.Zero) mouseHook = SetWindowsHookEx(14, OnMouse, GetModuleHandle(null), 0);
        if (!mouse && mouseHook != IntPtr.Zero) { UnhookWindowsHookEx(mouseHook); mouseHook = IntPtr.Zero; }
        if (keys && keyHook == IntPtr.Zero) keyHook = SetWindowsHookEx(13, OnKey, GetModuleHandle(null), 0);
        if (!keys && keyHook != IntPtr.Zero) { UnhookWindowsHookEx(keyHook); keyHook = IntPtr.Zero; Down.Clear(); }
        if (!Has("codes")) Typed.Clear();
        if (held != null && !Has(held)) Release();
        var listen = new[] { new Listen { Page = 0x0D, Usage = 0x05, Flags = touch ? 0x100u : 0x1u, Window = touch ? window : IntPtr.Zero } };
        RegisterRawInputDevices(listen, 1, (uint)Marshal.SizeOf(typeof(Listen)));
    }

    static IntPtr Receive(IntPtr target, uint message, IntPtr w, IntPtr l)
    {
        if (message == REFRESH) Refresh();
        if (message == 0x00FF) try { Touch(l); } catch (Exception e) { Console.Error.WriteLine(e.Message); }
        return DefWindowProc(target, message, w, l);
    }

    static string Number(double value) { return value.ToString("0.####", CultureInfo.InvariantCulture); }

    static void Hold(string what)
    {
        held = what;
        used = false;
        sumX = sumY = 0;
        Say("{\"t\":\"held\",\"what\":\"" + what + "\"}");
    }

    static void Release()
    {
        Flush();
        Say("{\"t\":\"held\",\"what\":null}");
        held = null;
        heldButton = 0;
    }

    static void Flush()
    {
        if (sumX == 0 && sumY == 0) return;
        Say("{\"t\":\"moved\",\"x\":" + Number(sumX) + ",\"y\":" + Number(sumY) + "}");
        sumX = sumY = 0;
        lastMove = Clock.ElapsedMilliseconds;
    }

    static bool Touching { get { return fingerDown || Clock.ElapsedMilliseconds - lastTouch < 60; } }

    static IntPtr Mouse(int code, IntPtr message, IntPtr data)
    {
        if (code < 0) return CallNextHookEx(IntPtr.Zero, code, message, data);
        var mouse = (MouseData)Marshal.PtrToStructure(data, typeof(MouseData));
        if (mouse.Info == Ours) return CallNextHookEx(IntPtr.Zero, code, message, data);
        var id = (int)message;
        if (id == 0x200)
        {
            if (Has("numpad") && Touching) return new IntPtr(1);
            if (held == null) return CallNextHookEx(IntPtr.Zero, code, message, data);
            Point at;
            GetCursorPos(out at);
            if (held != "pad" || !Touching)
            {
                used = true;
                sumX += mouse.At.X - at.X;
                sumY += mouse.At.Y - at.Y;
                if (Clock.ElapsedMilliseconds - lastMove >= 12) Flush();
            }
            return new IntPtr(1);
        }
        if (Has("numpad") && Touching && (id == 0x201 || id == 0x202 || id == 0x204 || id == 0x205)) return new IntPtr(1);
        if (id == 0x20B && Has("wheel") && held == null)
        {
            heldButton = mouse.Extra >> 16;
            Hold("wheel");
            return new IntPtr(1);
        }
        if (id == 0x20C && held == "wheel" && mouse.Extra >> 16 == heldButton)
        {
            var button = heldButton;
            var tapped = !used;
            Release();
            // A quick press is still Back or Forward.
            if (tapped) ThreadPool.QueueUserWorkItem(_ => SendMouse(2, new[]
            {
                new MouseInput { Extra = button, Flags = 0x80, Info = Ours },
                new MouseInput { Extra = button, Flags = 0x100, Info = Ours }
            }, Marshal.SizeOf(typeof(MouseInput))));
            return new IntPtr(1);
        }
        if (id == 0x20A && Has("edge"))
        {
            var side = Edge(mouse.At);
            if (side != null)
            {
                var now = Clock.ElapsedMilliseconds;
                var by = (short)(mouse.Extra >> 16);
                // A touchpad sends many tiny steps, and one swipe should not pass through ten desktops.
                if (side == "right" || now - lastEdge > 350) Say("{\"t\":\"edge\",\"side\":\"" + side + "\",\"by\":" + Number(by / 120.0) + "}");
                lastEdge = now;
                return new IntPtr(1);
            }
        }
        return CallNextHookEx(IntPtr.Zero, code, message, data);
    }

    static string Edge(Point at)
    {
        var info = new Monitor { Size = Marshal.SizeOf(typeof(Monitor)) };
        if (!GetMonitorInfo(MonitorFromPoint(at, 2), ref info)) return null;
        return at.X >= info.Right - 2 ? "right" : at.Y <= info.Top + 1 ? "top" : null;
    }

    static IntPtr Key(int code, IntPtr message, IntPtr data)
    {
        if (code < 0) return CallNextHookEx(IntPtr.Zero, code, message, data);
        var key = (KeyData)Marshal.PtrToStructure(data, typeof(KeyData));
        if (key.Info == Ours) return CallNextHookEx(IntPtr.Zero, code, message, data);
        var down = (int)message == 0x100 || (int)message == 0x104;
        var fresh = down ? Down.Add(key.Key) : !Down.Remove(key.Key);

        if (Has("sounds") && (fresh || !down))
            Say("{\"t\":\"key\",\"down\":" + Helper.Json(down) + ",\"big\":" + Helper.Json(key.Key == 0x20 || key.Key == 0x0D || key.Key == 0x08) + "}");
        var tool = key.Key == PAD_KEY ? "pad" : key.Key == DRAW_KEY ? "shapes" : null;
        if (tool != null && Has(tool))
        {
            if (down && held == null) Hold(tool);
            else if (!down && held == tool)
            {
                // Letting go of Alt on its own opens the menu of the app, so something else is pressed in between.
                if (used) Press(new[] { KeyOf(NOTHING, false), KeyOf(NOTHING, true) });
                Release();
            }
        }
        if (down && key.Key == ESCAPE && Has("numpad")) { Say("{\"t\":\"numpad-off\"}"); return new IntPtr(1); }
        if (down && Has("codes") && Follow(key)) return new IntPtr(1);
        return CallNextHookEx(IntPtr.Zero, code, message, data);
    }

    static bool Follow(KeyData key)
    {
        if (key.Key == 0x08) { if (Typed.Length > 0) Typed.Length--; return false; }
        if (key.Key >= 0xA0 && key.Key <= 0xA5 || key.Key == 0x14) return false;
        if (GetAsyncKeyState(0x5B) < 0 || GetAsyncKeyState(0x5C) < 0 || (GetAsyncKeyState(0x11) < 0) != (GetAsyncKeyState(0x12) < 0)) { Typed.Clear(); return false; }
        var keys = new byte[256];
        foreach (var each in new[] { 0x10, 0x11, 0x12 }) if (GetAsyncKeyState(each) < 0) keys[each] = 0x80;
        if ((GetKeyState(0x14) & 1) != 0) keys[0x14] = 1;
        var text = new StringBuilder(8);
        // The 4 keeps Windows from forgetting an accent that is waiting for its letter.
        var got = ToUnicodeEx(key.Key, key.Scan, keys, text, text.Capacity, 4, GetKeyboardLayout(GetWindowThreadProcessId(GetForegroundWindow(), IntPtr.Zero)));
        if (got <= 0 || char.IsControl(text[0])) { Typed.Clear(); return false; }
        Typed.Append(text.ToString(0, got));
        var list = codes;
        var most = list.Count == 0 ? 0 : list.Keys.Max(one => one.Length);
        if (Typed.Length > most) Typed.Remove(0, Typed.Length - most);
        var typed = Typed.ToString();
        var found = list.Keys.Where(one => typed.EndsWith(one, StringComparison.Ordinal)).OrderByDescending(one => one.Length).FirstOrDefault();
        if (found == null) return false;
        Typed.Clear();
        var answer = list[found];
        // The last key of the code is never let through, so it does not have to be erased.
        ThreadPool.QueueUserWorkItem(_ => Write(found.Length - got, answer));
        return true;
    }

    static Input KeyOf(int key, bool up) { return new Input { Type = 1, Key = (ushort)key, Flags = up ? 2u : 0u, Info = Ours }; }

    static void Press(Input[] keys) { SendInput((uint)keys.Length, keys, Marshal.SizeOf(typeof(Input))); }

    static void Write(int erase, string text)
    {
        var keys = new List<Input>();
        for (var i = 0; i < erase; i++) { keys.Add(KeyOf(0x08, false)); keys.Add(KeyOf(0x08, true)); }
        foreach (var letter in text)
        {
            if (letter == '\n') { keys.Add(KeyOf(0x0D, false)); keys.Add(KeyOf(0x0D, true)); continue; }
            keys.Add(new Input { Type = 1, Scan = letter, Flags = 4, Info = Ours });
            keys.Add(new Input { Type = 1, Scan = letter, Flags = 6, Info = Ours });
        }
        Press(keys.ToArray());
    }

    /** Presses keys together, such as "17+91+37". */
    public static void Chord(string line)
    {
        var keys = line.Split('+').Select(int.Parse).ToArray();
        Press(keys.Select(key => KeyOf(key, false)).Concat(keys.Reverse().Select(key => KeyOf(key, true))).ToArray());
    }

    public static void Digit(string text) { Write(0, text); }

    public static void Brightness(int level)
    {
        using (var search = new ManagementObjectSearcher("root\\wmi", "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE"))
            foreach (ManagementObject screen in search.Get())
                using (screen) screen.InvokeMethod("WmiSetBrightness", new object[] { 0u, (byte)Math.Max(0, Math.Min(100, level)) });
    }

    static void FindPads()
    {
        uint count = 0;
        var size = (uint)Marshal.SizeOf(typeof(RawDevice));
        GetRawInputDeviceList(null, ref count, size);
        var list = new RawDevice[count];
        if (count == 0 || GetRawInputDeviceList(list, ref count, size) == uint.MaxValue) return;
        foreach (var one in list.Where(one => one.Type == 2))
        {
            uint length = 32;
            var info = Marshal.AllocHGlobal(32);
            try
            {
                Marshal.WriteInt32(info, 32);
                if (GetRawInputDeviceInfo(one.Device, 0x2000000b, info, ref length) == uint.MaxValue) continue;
                if (Marshal.ReadInt16(info, 20) == 0x0D && Marshal.ReadInt16(info, 22) == 0x05) PadOf(one.Device);
            }
            finally { Marshal.FreeHGlobal(info); }
        }
    }

    static Pad PadOf(IntPtr device)
    {
        Pad pad;
        if (Pads.TryGetValue(device, out pad)) return pad;
        uint size = 0;
        GetRawInputDeviceInfo(device, 0x20000005, IntPtr.Zero, ref size);
        if (size == 0) return null;
        pad = new Pad { Parsed = Marshal.AllocHGlobal((int)size) };
        GetRawInputDeviceInfo(device, 0x20000005, pad.Parsed, ref size);
        var caps = Marshal.AllocHGlobal(64);
        HidP_GetCaps(pad.Parsed, caps);
        var count = (ushort)Marshal.ReadInt16(caps, 48);
        Marshal.FreeHGlobal(caps);
        var values = Marshal.AllocHGlobal(count * 72);
        HidP_GetValueCaps(0, values, ref count, pad.Parsed);
        var fingers = new SortedDictionary<ushort, Finger>();
        for (var i = 0; i < count; i++)
        {
            var at = i * 72;
            var usage = Marshal.ReadInt16(values, at + 56);
            if (Marshal.ReadInt16(values, at) != 1 || usage != 0x30 && usage != 0x31) continue;
            var link = (ushort)Marshal.ReadInt16(values, at + 6);
            if (!fingers.ContainsKey(link)) fingers[link] = new Finger { Link = link };
            var min = Marshal.ReadInt32(values, at + 40);
            var max = Marshal.ReadInt32(values, at + 44);
            if (usage == 0x30) { fingers[link].MinX = min; fingers[link].MaxX = max; }
            else { fingers[link].MinY = min; fingers[link].MaxY = max; }
        }
        Marshal.FreeHGlobal(values);
        pad.Fingers.AddRange(fingers.Values.Where(finger => finger.MaxX > finger.MinX && finger.MaxY > finger.MinY));
        return Pads[device] = pad;
    }

    static void Touch(IntPtr input)
    {
        uint size = 0;
        var header = (uint)Marshal.SizeOf(typeof(RawHeader));
        GetRawInputData(input, 0x10000003, IntPtr.Zero, ref size, header);
        if (size == 0) return;
        var data = Marshal.AllocHGlobal((int)size);
        try
        {
            if (GetRawInputData(input, 0x10000003, data, ref size, header) != size) return;
            var raw = (RawHeader)Marshal.PtrToStructure(data, typeof(RawHeader));
            var pad = raw.Type == 2 ? PadOf(raw.Device) : null;
            if (pad == null) return;
            var length = Marshal.ReadInt32(data, (int)header);
            var report = IntPtr.Add(data, (int)header + 8);
            var fingers = new List<double[]>();
            foreach (var finger in pad.Fingers)
            {
                var usages = new ushort[16];
                uint count = 16;
                int x, y;
                if (HidP_GetUsages(0, 0x0D, finger.Link, usages, ref count, pad.Parsed, report, (uint)length) != 0x110000 || !usages.Take((int)count).Contains((ushort)0x42)) continue;
                if (HidP_GetUsageValue(0, 1, finger.Link, 0x30, out x, pad.Parsed, report, (uint)length) != 0x110000) continue;
                if (HidP_GetUsageValue(0, 1, finger.Link, 0x31, out y, pad.Parsed, report, (uint)length) != 0x110000) continue;
                fingers.Add(new[] { (x - finger.MinX) / (double)(finger.MaxX - finger.MinX), (y - finger.MinY) / (double)(finger.MaxY - finger.MinY) });
            }
            var was = fingerDown;
            fingerDown = fingers.Count > 0;
            lastTouch = Clock.ElapsedMilliseconds;
            if (held != "pad" && !Has("numpad")) return;
            if (held == "pad") used = true;
            if (fingerDown) Say("{\"t\":\"touch\",\"x\":" + Number(fingers[0][0]) + ",\"y\":" + Number(fingers[0][1]) + ",\"count\":" + fingers.Count + "}");
            else if (was) Say("{\"t\":\"touch\",\"count\":0}");
        }
        finally { Marshal.FreeHGlobal(data); }
    }
}
