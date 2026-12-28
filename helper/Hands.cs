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
    [StructLayout(LayoutKind.Sequential)] struct Monitor { public int Size; public int Left, Top, Right, Bottom; public int WorkLeft, WorkTop, WorkRight, WorkBottom; public uint Flags; }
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
    [DllImport("user32.dll")] static extern IntPtr MonitorFromPoint(Point at, uint flags);
    [DllImport("user32.dll")] static extern bool GetMonitorInfo(IntPtr monitor, ref Monitor info);
    [DllImport("user32.dll", SetLastError = true)] static extern uint SendInput(uint count, Input[] inputs, int size);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern short GetKeyState(int key);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window, IntPtr process);
    [DllImport("user32.dll")] static extern IntPtr GetKeyboardLayout(uint thread);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int ToUnicodeEx(uint key, uint scan, byte[] keys, StringBuilder text, int size, uint flags, IntPtr layout);

    const uint REFRESH = 0x8001;
    /** Marks what this helper types, so that it never answers itself. */
    static readonly IntPtr Ours = new IntPtr(0x7AC71E55);
    static readonly BlockingCollection<string> Said = new BlockingCollection<string>();
    static readonly Hook OnMouse = Mouse, OnKey = Key;
    static readonly WindowProc OnMessage = Receive;
    static readonly StringBuilder Typed = new StringBuilder();
    static readonly Stopwatch Clock = Stopwatch.StartNew();
    static volatile HashSet<string> on = new HashSet<string>();
    static volatile Dictionary<string, string> codes = new Dictionary<string, string>();
    static IntPtr window, mouseHook, keyHook;
    static long lastEdge;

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
        Refresh();
        Message message;
        while (GetMessage(out message, IntPtr.Zero, 0, 0) > 0) DispatchMessage(ref message);
    }

    static void Refresh()
    {
        bool mouse = Has("edge"), keys = Has("codes");
        if (mouse && mouseHook == IntPtr.Zero) mouseHook = SetWindowsHookEx(14, OnMouse, GetModuleHandle(null), 0);
        if (!mouse && mouseHook != IntPtr.Zero) { UnhookWindowsHookEx(mouseHook); mouseHook = IntPtr.Zero; }
        if (keys && keyHook == IntPtr.Zero) keyHook = SetWindowsHookEx(13, OnKey, GetModuleHandle(null), 0);
        if (!keys && keyHook != IntPtr.Zero) { UnhookWindowsHookEx(keyHook); keyHook = IntPtr.Zero; }
        if (!Has("codes")) Typed.Clear();
    }

    static IntPtr Receive(IntPtr target, uint message, IntPtr w, IntPtr l)
    {
        if (message == REFRESH) Refresh();
        return DefWindowProc(target, message, w, l);
    }

    static string Number(double value) { return value.ToString("0.####", CultureInfo.InvariantCulture); }

    static IntPtr Mouse(int code, IntPtr message, IntPtr data)
    {
        if (code < 0) return CallNextHookEx(IntPtr.Zero, code, message, data);
        var mouse = (MouseData)Marshal.PtrToStructure(data, typeof(MouseData));
        var id = (int)message;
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

    public static void Brightness(int level)
    {
        using (var search = new ManagementObjectSearcher("root\\wmi", "SELECT * FROM WmiMonitorBrightnessMethods WHERE Active=TRUE"))
            foreach (ManagementObject screen in search.Get())
                using (screen) screen.InvokeMethod("WmiSetBrightness", new object[] { 0u, (byte)Math.Max(0, Math.Min(100, level)) });
    }
}
