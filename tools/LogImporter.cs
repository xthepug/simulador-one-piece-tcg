// Convierte los CombatLogs de OPTCGSim en eventos JSON por linea.
// Sin nombres de jugadores, y sin la mano ni los robos ocultos del rival.
// Jugador 1 = dueno de esta instalacion ("me"); jugador 2 = rival ("opp").
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

public static class LogImporter
{
    static readonly Regex Id = new Regex(@"(?:OP|ST|EB|PRB)\d\d-\d{3}|P-\d{3}");
    static string B64(string s) { try { return Encoding.UTF8.GetString(Convert.FromBase64String(s)); } catch (FormatException) { return s; } }
    static string Ids(string s) { return "[" + string.Join(",", Id.Matches(Regex.Replace(s, "<[^>]+>", "")).Cast<Match>().Select(m => "\"" + m.Value + "\"")) + "]"; }
    static string First(string s) { var m = Id.Match(s); return m.Success ? m.Value : null; }

    public static string Run(string dir, string outDir)
    {
        Directory.CreateDirectory(outDir); var report = new StringBuilder(); int games = 0, skipped = 0;
        foreach (string file in Directory.GetFiles(dir, "*.log", SearchOption.AllDirectories).OrderBy(Path.GetFileName))
        {
            string[] lines;
            using (var r = new StreamReader(new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.ReadWrite), Encoding.UTF8)) lines = r.ReadToEnd().Split('\n');
            var names = new Dictionary<string, int>(); string l1 = null, l2 = null;
            foreach (string l in lines.Where(x => x.StartsWith("RZ1|PLY|")))
            {
                var p = l.TrimEnd('\r').Split('|'); if (p.Length < 5 || p[3] == "") continue;
                names[p[3]] = int.Parse(p[2]); if (p[2] == "1") l1 = p[4]; else l2 = p[4];
            }
            var ev = new List<string>(); int turns = 0, decisions = 0; string end = null; int? firstPlayer = null;
            foreach (string raw in lines)
            {
                string l = raw.TrimEnd('\r');
                if (l.StartsWith("RZ1|SEM|"))
                {
                    var p = l.Split('|'); string key = B64(p[4]).Replace("Log.", ""); int who = int.Parse(p[3]);
                    if (key == "VersionNumber" || (key == "DrawCard" && who == 2)) continue;
                    if (key == "EndTurn") turns++;
                    if (key == "Concede" || key == "Quit") { if (end == null) end = key + ":" + who; }
                    if (key == "Msg.ChoseFirst") firstPlayer = who; if (key == "Msg.ChoseSecond") firstPlayer = 3 - who;
                    if (who == 1 && (key == "Attack" || key == "Deploy" || key == "Counter" || key == "UseCounter" || key == "Blocker" || key == "Mulligan" || key.StartsWith("AttachDon"))) decisions++;
                    string src = p.Length > 5 ? First(B64(p[5])) : null, tgt = p.Length > 6 ? First(B64(p[6])) : null;
                    var s = "{\"e\":\"" + key.Replace("Msg.", "") + "\",\"p\":" + who;
                    if (src != null) s += ",\"src\":\"" + src + "\""; if (tgt != null) s += ",\"tgt\":\"" + tgt + "\"";
                    if (p.Length > 7 && p[7] != "-999" && p[7] != "") s += ",\"a\":" + p[7]; if (p.Length > 8 && p[8] != "-999" && p[8] != "") s += ",\"b\":" + p[8];
                    ev.Add(s + "}"); continue;
                }
                var m = Regex.Match(l, @"^\[(.+?)\] (Hand before Mulligan|Hand after Mulligan|Hand|Board|Trash|Life): (.*)$");
                int who2; if (!m.Success || !names.TryGetValue(m.Groups[1].Value, out who2)) continue;
                string f = m.Groups[2].Value;
                if (f == "Life") ev.Add("{\"e\":\"Life\",\"p\":" + who2 + ",\"a\":" + int.Parse(m.Groups[3].Value) + "}");
                else if (f.StartsWith("Hand") && who2 == 2) ev.Add("{\"e\":\"HandCount\",\"p\":2,\"a\":" + Id.Matches(m.Groups[3].Value).Count + "}");
                else ev.Add("{\"e\":\"" + f.Replace(" ", "") + "\",\"p\":" + who2 + ",\"cards\":" + Ids(m.Groups[3].Value) + "}");
            }
            // Menos de 4 turnos o 10 decisiones no dice nada del estilo de juego.
            if (turns < 4 || decisions < 10) { skipped++; continue; }
            string date = Path.GetFileName(file).Substring(0, 19); games++;
            string head = "{\"e\":\"Game\",\"date\":\"" + date + "\",\"me\":\"" + l1 + "\",\"opp\":\"" + l2 + "\",\"first\":" + (firstPlayer.HasValue ? firstPlayer.Value.ToString() : "null") + ",\"end\":" + (end == null ? "\"played_out\"" : "\"" + end + "\"") + "}";
            string text = head + "\n" + string.Join("\n", ev) + "\n";
            foreach (string n in names.Keys) if (text.Contains(n)) throw new Exception("Queda un nombre en " + date);
            File.WriteAllText(Path.Combine(outDir, date + ".jsonl"), text, new UTF8Encoding(false));
            report.AppendLine(date + " " + l1 + " vs " + l2 + " turnos=" + turns + " decisiones=" + decisions + " fin=" + (end ?? "completa"));
        }
        return report + "Importadas " + games + ", descartadas " + skipped;
    }
}
