// "Pick the command for the job" (11 Dec): the Linux lesson's Explore view. Six everyday jobs on a web server; pick up
// to two commands for each and see why each one helps or doesn't. The right pair shows the real command line and its
// output (Ubuntu 22.04, shortened where marked), so the lesson's "commands by job" idea is something you try, not a
// list. Pure; tests/explore.test.mjs. The terminal labs are where you type them for real.
import { mountChooser, cleanPicks, esc } from "./chooser.js";

export const BUDGET = 2;
export const COMMANDS = {
  ls: { label: "ls", sub: "List what's in a folder" },
  cat: { label: "cat", sub: "Print a whole file" },
  grep: { label: "grep", sub: "Keep only lines that match" },
  wc: { label: "wc", sub: "Count lines, words, bytes" },
  head: { label: "head", sub: "First few lines" },
  tail: { label: "tail", sub: "Last lines, or follow new ones" },
  find: { label: "find", sub: "Search folders for files" },
  ps: { label: "ps", sub: "Running processes" },
  ss: { label: "ss", sub: "Network sockets" },
  chmod: { label: "chmod", sub: "Change permissions" },
};
// Why a command doesn't fit a job, when it's a tempting pick. Anything else gets its general line.
export const JOBS = {
  failed: {
    label: "Count failed logins", about: "How many failed SSH password attempts are in /var/log/auth.log?",
    answer: ["grep", "wc"], cmd: `grep "Failed password" /var/log/auth.log | wc -l`, out: "412",
    why: { grep: "Keeps only the failed attempts.", wc: "wc -l counts the lines grep passes on." },
    not: { cat: "Prints all 9,000 lines for you to count by eye.", tail: "Shows only the end of the file, not every attempt.", head: "Shows only the start of the file." },
  },
  cpu: {
    label: "Find the busy process", about: "The server is slow. Which process is using the most CPU?",
    answer: ["ps", "head"], cmd: "ps aux --sort=-%cpu | head -3",
    out: "USER         PID %CPU %MEM    VSZ   RSS TTY      STAT START   TIME COMMAND\nwww-data    2231 97.9  1.4 412300 56120 ?        R    09:14  41:02 python3 /opt/reports/nightly.py\nmysql        904  3.1  9.8 1792440 391204 ?      Ssl  Dec10  12:40 /usr/sbin/mysqld",
    why: { ps: "ps aux lists every process; --sort=-%cpu puts the busiest first.", head: "head -3 keeps the header and the top two." },
    not: { ss: "Shows network connections, not CPU use.", cat: "There is no single file listing CPU use to read." },
  },
  port: {
    label: "Is SSH listening?", about: "Is anything listening for connections on port 22?",
    answer: ["ss", "grep"], cmd: "ss -tln | grep :22",
    out: "LISTEN 0      128          0.0.0.0:22         0.0.0.0:*\nLISTEN 0      128             [::]:22            [::]:*",
    why: { ss: "ss -tln lists listening TCP ports as numbers.", grep: "Keeps only the lines for port 22." },
    not: { ps: "Shows sshd is running, but not which port it's listening on.", cat: "There's no single file to read for this." },
  },
  where: {
    label: "Find a file", about: "Somewhere on this server is a script called backup.sh. Where?",
    answer: ["find"], cmd: "find / -name backup.sh 2>/dev/null", out: "/opt/backup/backup.sh",
    why: { find: "Searches every folder under / for that name; 2>/dev/null hides the \"Permission denied\" noise." },
    not: { ls: "Lists one folder at a time: you'd have to guess where to look.", grep: "Searches inside files, not for file names." },
  },
  watch: {
    label: "Watch a log live", about: "You want to see new errors from the web server as they happen.",
    answer: ["tail"], cmd: "tail -f /var/log/nginx/error.log",
    out: `2026/12/11 09:20:14 [error] 914#914: *2207 open() "/var/www/html/wp-login.php" failed (2: No such file or directory), client: 203.0.113.45, server: _, request: "GET /wp-login.php HTTP/1.1", host: "198.51.100.10"`,
    why: { tail: "tail -f prints the last lines, then keeps printing new ones until you press Ctrl+C." },
    not: { cat: "Prints the file once and stops: you'd miss what comes next.", head: "Shows the oldest lines, not the new ones." },
  },
  lock: {
    label: "Lock down a script", about: "Only the owner should be able to read, change or run deploy.sh.",
    answer: ["chmod"], cmd: "chmod 700 deploy.sh && ls -l deploy.sh",
    out: "-rwx------ 1 analyst analyst 1204 Dec 11 09:22 deploy.sh",
    why: { chmod: "700 gives the owner read, write and run (7) and the group and everyone else nothing (0)." },
    not: { ls: "ls -l shows the permissions, but doesn't change them." },
  },
};

export function assess(job, picks) {
  if (!Object.hasOwn(JOBS, job)) return null;
  const j = JOBS[job], p = cleanPicks(MODEL, picks);
  const rows = p.map(c => j.answer.includes(c) ? { state: "good", title: c, text: j.why[c] }
    : { state: "none", title: c, text: (Object.hasOwn(j.not, c) && j.not[c]) || `${COMMANDS[c].sub}: not what this job needs.` });
  const right = p.filter(c => j.answer.includes(c)).length, extra = p.length - right;
  const done = right === j.answer.length;
  const verdict = done && !extra ? { kind: "good", title: "That's the one", text: j.answer.length > 1 ? "The pipe | passes the first command's output to the second." : "One command does it." }
    : done ? { kind: "part", title: "It works, with a spare", text: "One of your picks isn't needed here." }
    : right ? { kind: "part", title: "Half there", text: "That's one piece. What would finish the job?" }
    : { kind: "bad", title: p.length ? "Not for this job" : "Pick a command", text: p.length ? "Read what each pick does, then try another." : `Tick up to ${BUDGET} commands.` };
  const picture = `<pre class="xc-term" aria-label="Terminal"><span class="xc-pr">analyst@web-01:~$</span> ${done ? esc(j.cmd) + "\n" + esc(j.out) : `<span class="xc-cur" aria-hidden="true">_</span><span class="sr-only">waiting for a command</span>`}</pre>`;
  return { rows: rows.length ? rows : [{ state: "none", title: "Nothing picked yet", text: "Each command does one job well. Some jobs need two joined with a pipe." }], verdict, picture };
}

export const MODEL = {
  kind: "linux", title: "Pick the command for the job",
  brief: `Six everyday jobs on a web server. Pick up to ${BUDGET} commands for each and see what they do.`,
  scenarioLabel: "Job", scenarios: JOBS,
  optionsLabel: "Commands", options: COMMANDS, budget: BUDGET,
  assess, best: job => [...JOBS[job].answer],
  foot: "Output as Ubuntu 22.04 prints it, from a fictional server; the process list is cut to three lines. Type them for real in the Linux terminal lab.",
  praise: "Small tools, each doing one job, joined by pipes: that's the Linux way.",
};
export const mount = (el, opts) => mountChooser(el, MODEL, opts);
