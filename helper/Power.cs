using System;
using System.Runtime.InteropServices;
using System.Threading;
using Microsoft.Win32;
using Windows.Devices.Sensors;

static class Power
{
    [DllImport("wlanapi.dll")] static extern int WlanOpenHandle(uint version, IntPtr reserved, out uint got, out IntPtr handle);
    [DllImport("wlanapi.dll")] static extern int WlanEnumInterfaces(IntPtr handle, IntPtr reserved, out IntPtr list);
    [DllImport("wlanapi.dll")] static extern int WlanQueryInterface(IntPtr handle, ref Guid card, int what, IntPtr reserved, out int size, out IntPtr data, IntPtr type);
    [DllImport("wlanapi.dll")] static extern void WlanFreeMemory(IntPtr memory);
    [DllImport("powrprof.dll")] static extern uint PowerGetActiveScheme(IntPtr root, out IntPtr scheme);
    [DllImport("powrprof.dll")] static extern uint PowerSetActiveScheme(IntPtr root, IntPtr scheme);
    [DllImport("powrprof.dll")] static extern uint PowerReadACValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerWriteACValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, uint value);
    [DllImport("powrprof.dll")] static extern uint PowerReadDCValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, out uint value);
    [DllImport("powrprof.dll")] static extern uint PowerWriteDCValueIndex(IntPtr root, IntPtr scheme, ref Guid group, ref Guid setting, uint value);
    [DllImport("kernel32.dll")] static extern IntPtr LocalFree(IntPtr memory);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern IntPtr SendMessageTimeout(IntPtr window, uint message, IntPtr w, string l, uint flags, uint wait, out IntPtr result);

    static Guid buttons = new Guid("4f971e89-eebd-4455-a8de-9e59040e7347");
    static Guid lid = new Guid("5ca83367-6e45-459f-a27b-476b1d01c936");
    static readonly object Gate = new object();
    static uint[] before;
    static IntPtr wlan;
    static Guid card;
    public static volatile bool Walking, Watching;

    static bool FindCard()
    {
        uint got;
        IntPtr list;
        if (WlanOpenHandle(2, IntPtr.Zero, out got, out wlan) != 0 || WlanEnumInterfaces(wlan, IntPtr.Zero, out list) != 0) return false;
        try
        {
            if (Marshal.ReadInt32(list) == 0) return false;
            card = (Guid)Marshal.PtrToStructure(IntPtr.Add(list, 8), typeof(Guid));
            return true;
        }
        finally { WlanFreeMemory(list); }
    }

    public static void Watch()
    {
        var wifi = false;
        LightSensor sensor = null;
        try { wifi = FindCard(); } catch (DllNotFoundException) { }
        try { sensor = LightSensor.GetDefault(); } catch (Exception e) { Console.Error.WriteLine(e.Message); }
        Console.WriteLine("{\"t\":\"has\",\"wifi\":" + Helper.Json(wifi) + ",\"light\":" + Helper.Json(sensor != null) + "}");
        if (!wifi && sensor == null) return;
        while (true)
        {
            Thread.Sleep(700);
            if (wifi && Walking) Console.WriteLine("{\"t\":\"wifi\",\"signal\":" + Signal() + "}");
            if (sensor != null && Watching)
            {
                var now = sensor.GetCurrentReading();
                if (now != null) Console.WriteLine("{\"t\":\"lux\",\"lux\":" + (int)now.IlluminanceInLux + "}");
            }
        }
    }

    static string Signal()
    {
        int size;
        IntPtr data;
        if (WlanQueryInterface(wlan, ref card, 0x10000102, IntPtr.Zero, out size, out data, IntPtr.Zero) != 0) return "null";
        try { return Marshal.ReadInt32(data).ToString(); }
        finally { WlanFreeMemory(data); }
    }

    static bool Lid(Func<uint, uint, uint[]> next)
    {
        IntPtr scheme;
        if (PowerGetActiveScheme(IntPtr.Zero, out scheme) != 0) return false;
        try
        {
            uint plugged, battery;
            if (PowerReadACValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, out plugged) != 0) return false;
            if (PowerReadDCValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, out battery) != 0) return false;
            var value = next(plugged, battery);
            if (value[0] == plugged && value[1] == battery) return true;
            return PowerWriteACValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, value[0]) == 0
                && PowerWriteDCValueIndex(IntPtr.Zero, scheme, ref buttons, ref lid, value[1]) == 0
                && PowerSetActiveScheme(IntPtr.Zero, scheme) == 0;
        }
        finally { LocalFree(scheme); }
    }

    static void Say(uint[] was)
    {
        Console.WriteLine("{\"t\":\"lid\",\"was\":" + (was == null ? "null" : "[" + was[0] + "," + was[1] + "]") + "}");
    }

    /** Level 0 puts it back, 1 stays on while plugged in, 2 stays on with the battery too. */
    public static void Stay(int level)
    {
        lock (Gate)
        {
            if (level == 0)
            {
                if (before == null || !Lid((plugged, battery) => before)) return;
                before = null;
                Say(null);
                return;
            }
            Lid((plugged, battery) =>
            {
                if (before == null)
                {
                    before = new[] { plugged, battery };
                    // Said before it is changed, so that Tactless can undo it even after a power cut.
                    Say(before);
                }
                return new uint[] { 0, level == 2 ? 0 : before[1] };
            });
        }
    }

    public static void Repair(uint[] was)
    {
        lock (Gate) if (before == null && Lid((plugged, battery) => was)) Say(null);
    }

    public static void Dark(bool dark)
    {
        using (var key = Registry.CurrentUser.CreateSubKey("Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize"))
            foreach (var name in new[] { "AppsUseLightTheme", "SystemUsesLightTheme" }) key.SetValue(name, dark ? 0 : 1, RegistryValueKind.DWord);
        IntPtr result;
        SendMessageTimeout(new IntPtr(0xFFFF), 0x001A, IntPtr.Zero, "ImmersiveColorSet", 2, 200, out result);
    }
}
