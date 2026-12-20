using System.IO;
internal static class Fixture {
    public static void Main(){File.WriteAllText("launched.txt","ok");System.Threading.Thread.Sleep(400);}
}
