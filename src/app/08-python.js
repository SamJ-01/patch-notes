/* PYTHON WORKSHOP — real CPython via Pyodide, loaded only when the learner opens this view. */
let pyRuntime = null, pyLoading = null;
const PY_TOPICS = [
  ["hello","01","Hello, world!","Your first program and print()"],
  ["variables","02","Variables & types","Store text, numbers and true/false values"],
  ["input","03","Input & output","Let a person interact with your program"],
  ["conditions","04","Conditions","Make decisions with if, elif and else"],
  ["loops","05","Loops","Repeat work with for and while"],
  ["functions","06","Functions","Package reusable instructions with def"],
  ["lists","07","Lists","Keep multiple values in order"],
  ["dictionaries","08","Dictionaries","Store information as key-value pairs"],
  ["errors","09","Debugging","Read tracebacks and fix broken code"]
];
// Help when stuck (26 Nov, the owner: "like other labs, give hints, but also print to screen eventually"): three levels per
// exercise, as in the command-line labs. 1 a nudge (the idea, no code), 2 the shape (the code with ____ blanks), 3 the answer
// (working code shown on screen, with "Put it in the editor"). `first` is code to run before the answer (Debugging asks
// for the broken line first). Tested: every answer passes pyCheck, no shape does, and no nudge gives the code away.
const PY_HELP = {
  hello: { nudge: "print() shows whatever is inside its brackets. Words go inside quotation marks, exactly as you want them shown.",
    shape: 'print("____")', answer: 'print("Hello, world!")' },
  variables: { nudge: "Give the variable a name, an equals sign, then a place name in quotation marks. Then print the variable's name, without quotes.",
    shape: 'city = "____"\nprint(____)', answer: 'city = "London"\nprint(city)' },
  input: { nudge: "input() hands back whatever the person typed. Keep it in a variable, then use that variable inside print().",
    shape: 'name = ____("Name? ")\nprint("Hello", ____)', answer: 'name = input("Name? ")\nprint("Hello", name)' },
  conditions: { nudge: "Set the score first. Then an if line that ends in a colon, an indented print, then else: with its own indented print.",
    shape: 'score = 72\nif score ____ 50:\n    print("Pass")\n____:\n    print("Try again")', answer: 'score = 72\nif score >= 50:\n    print("Pass")\nelse:\n    print("Try again")' },
  loops: { nudge: "range() stops just before its second number, so to reach 5 it has to end one higher.",
    shape: 'for number in range(____, ____):\n    print(number)', answer: 'for number in range(1, 6):\n    print(number)' },
  functions: { nudge: "def starts the function, its indented return line sends back the result, and print() calls it with a number.",
    shape: 'def double(number):\n    return ____\n\nprint(double(6))', answer: 'def double(number):\n    return number * 2\n\nprint(double(6))' },
  lists: { nudge: "Square brackets make a list. A for loop then visits each item, one per pass, and prints it.",
    shape: 'devices = ["laptop", "router", "server"]\nfor device in ____:\n    print(____)', answer: 'devices = ["laptop", "router", "server"]\nfor device in devices:\n    print(device)' },
  dictionaries: { nudge: "Curly brackets hold key: value pairs. Read a value with the dictionary's name, then the key in square brackets.",
    shape: 'device = {"hostname": "WEB-01"}\nprint(device[____])', answer: 'device = {"hostname": "WEB-01"}\nprint(device["hostname"])' },
  errors: { nudge: "Python won't add a number to text. Run the broken line first and read the error, then turn the text into a whole number before adding.",
    shape: 'number = 10\ntext = "5"\nprint(number + ____(text))', first: 'number = 10\ntext = "5"\nprint(number + text)', answer: 'number = 10\ntext = "5"\nprint(number + int(text))' },
};
// Has the exercise been done? Pure: the code, its output, whether that exact code ran without error, what was typed at an
// input() prompt, and whether the Debugging error was seen. Tested with every PY_HELP answer.
function pyCheck(id, { code = "", output = "", ran = false, inputValue = "", debugSeen = false } = {}) {
  const lines = output.trim().split(/\r?\n/).map(line => line.trim());
  const cityMatch = code.match(/city\s*=\s*["']([^"']+)["']/);
  if (!ran) return false;
  if (id === "hello") return /print\s*\(\s*["']Hello,\s*world!["']\s*\)/.test(code) && output.trim() === "Hello, world!";
  if (id === "variables") return Boolean(cityMatch) && /print\s*\(\s*city\s*\)/.test(code) && output.trim() === cityMatch[1];
  if (id === "input") return /name\s*=\s*input\s*\(/.test(code) && /print\s*\(\s*["']Hello["']\s*,\s*name\s*\)/.test(code) && Boolean(inputValue.trim()) && output.trim() === `Hello ${inputValue}`;
  if (id === "conditions") return /score\s*=\s*72/.test(code) && /if\s+score\s*>=\s*50/.test(code) && /else\s*:/.test(code) && lines.length === 1 && lines[0] === "Pass";
  if (id === "loops") return /for\s+\w+\s+in\s+range\s*\(\s*1\s*,\s*6\s*\)/.test(code) && lines.join(",") === "1,2,3,4,5";
  if (id === "functions") return /def\s+double\s*\(/.test(code) && /return\s+number\s*\*\s*2/.test(code) && /print\s*\(\s*double\s*\(\s*6\s*\)\s*\)/.test(code) && output.trim() === "12";
  if (id === "lists") return /devices\s*=\s*\[\s*["']laptop["']\s*,\s*["']router["']\s*,\s*["']server["']\s*\]/.test(code) && /for\s+\w+\s+in\s+devices\s*:\s+print\s*\(\s*\w+\s*\)/.test(code) && lines.join(",") === "laptop,router,server";
  if (id === "dictionaries") return /device\s*=\s*\{[^}]*["']hostname["']\s*:\s*["']WEB-01["']/.test(code) && /print\s*\(\s*device\s*\[\s*["']hostname["']\s*\]\s*\)/.test(code) && output.trim() === "WEB-01";
  if (id === "errors") return debugSeen && /number\s*=\s*10/.test(code) && /text\s*=\s*["']5["']/.test(code) && /int\s*\(\s*text\s*\)/.test(code) && /number\s*\+\s*int\s*\(\s*text\s*\)/.test(code) && /print\s*\(/.test(code) && output.trim() === "15";
  return false;
}
// Python workshop progress lives in saved progress (P.python: step id -> date first done), so it is exported, restored
// and counted like every other activity (5 Dec audit, H3). It used to sit in its own key, pn-python-completed
// ({ id: true }); pyMigrate moves those steps across once (pure, tested), and the old key is then removed.
const PY_XP = 10;
function pyMigrate(old, done, today) {
  const out = { ...done };
  if (!old || typeof old !== "object" || Array.isArray(old)) return out;
  for (const [id] of PY_TOPICS) if (old[id] === true && !out[id]) out[id] = today;
  return out;
}
{
  let old = null;
  try { old = JSON.parse(localStorage.getItem("pn-python-completed") || "null"); } catch (e) { old = null; }
  if (old) { P.python = pyMigrate(old, P.python || {}, todayStr()); saveP(); }
  try { localStorage.removeItem("pn-python-completed"); } catch (e) {}
}
const pyDone = () => PY_TOPICS.filter(([id]) => (P.python || {})[id]).length;

VIEWS.python = () => {
  main.innerHTML = `<div class="view py-workshop">
    <a class="link-btn" href="#learn">← Learn</a>
    <header class="view-head"><div class="eyebrow">Programming foundations · Interactive course</div><h1>Python, from zero</h1><p>Learn Python by writing it, running it, breaking it and fixing it. This is a real Python runtime in your browser, not a pretend code animation.</p></header>
    <div class="py-runtime panel"><span class="live-dot"></span><b id="py-status">Preparing Python runtime…</b><span class="muted">CPython via Pyodide</span></div>
    <div class="py-layout">
      <aside class="py-lessons panel"><h2>Course</h2><div class="py-progress"><div class="row"><span id="py-progress-label">0 of 9 steps complete</span><b id="py-progress-count">0%</b></div><div class="py-progress-track"><span id="py-progress-fill"></span></div></div><div id="py-topic-list">${PY_TOPICS.map(([id,n,t,d])=>`<button class="py-topic" data-topic="${id}"><span class="py-topic-number">${n}</span><b>${t}</b><small>${d}</small><span class="py-topic-status" aria-label="Not completed">○</span></button>`).join("")}</div></aside>
      <section class="py-main stack">
        <article class="panel py-explain"><div class="eyebrow" id="py-count">LESSON 01 / 09</div><h2 id="py-title">Hello, world!</h2><p id="py-desc">A program is a set of instructions. Python runs them from top to bottom.</p><div class="py-example" id="py-teach">print() displays information. Text goes inside quotation marks.</div></article>
        <section class="panel py-editor-panel">
          <div class="row py-editor-head"><div><span class="eyebrow">EDITOR</span><h3>main.py</h3></div><div class="row"><button class="btn ghost" id="py-reset">Clear editor</button><button class="btn brand" id="py-run">▶ Run code</button></div></div>
          <label class="sr-only" for="py-code">Python code editor</label><textarea id="py-code" spellcheck="false" autocapitalize="off" autocomplete="off" placeholder="# Type your Python code here"></textarea><div class="py-editor-help"><span>Python 3 · main.py · Start with a blank file</span><span><kbd>Ctrl</kbd> + <kbd>Enter</kbd> to run · <kbd>Esc</kbd> to leave the editor</span></div>
          <div class="py-console-head"><b>TERMINAL / OUTPUT</b><button class="link-btn" id="py-clear">Clear</button></div><pre id="py-output" aria-live="polite">Your program's output will appear here.</pre>
        </section>
        <section class="panel py-task"><div class="eyebrow">YOUR TURN</div><h3 id="py-task-title">Write your first line</h3><p id="py-task">Type a print() statement that displays Hello, world! Then run your code.</p><p class="py-type-first"><b>Type it yourself:</b> The editor starts empty. Read the lesson, write the Python code, then run it. Stuck? Hints come in three steps: the idea, the shape of the code, then the answer.</p><div class="py-help" id="py-help" aria-live="polite"></div><button class="btn ghost" id="py-hint">Show a hint</button><button class="btn brand" id="py-check">Check my exercise</button><p id="py-feedback" aria-live="polite"></p></section>
      </section>
    </div>
    <p class="py-next panel" id="py-next" hidden><b>Workshop done.</b> Use it at the prompt: the <a href="#path-python">Python tool path</a> has you read, change and write scripts in a terminal.</p>
    <p class="muted py-footnote">Practise at a terminal too: the <a href="#path-python">Python tool path</a>. Runs locally in your browser after the Python engine loads. The first visit needs an internet connection to download the runtime. Your code is not sent to PATCH//NOTES.</p>
  </div>`;
  let helpLevel = 0, current = "hello", lastRun = "", lastRunOk = false, lastInputValue = "", debugSeen = false, editor = null;
  const $p=id=>document.getElementById(id);
  const lessons={
    hello:["Hello, world!","A program is a set of instructions. Python runs them from top to bottom.","print() displays information. Text goes inside quotation marks.","Write your first line","Type a print() statement that displays Hello, world!, then run your code.","Write print(\"Hello, world!\") and notice the brackets and quotation marks."],
    variables:["Variables & types","A variable is a named place to keep a value. Python works out the type from the value you assign.","str = text · int = whole number · float = decimal · bool = True or False.","Create a variable","Create a variable called city containing a place name, then print it.","city = \"London\""],
    input:["Input & output","input() pauses and asks the user to type something. The answer is returned as text.","Use name = input(\"Name? \") to capture an answer. Use print() to show a response. Running this lesson opens a small browser input prompt.","Ask a question","Use input() to ask for a name, then greet that person.","name = input(\"Name? \")"],
    conditions:["Conditions","Programs can choose what to do. Python checks an if condition; elif checks another option; else catches everything left.","Indent the code inside each branch by four spaces. Use == to compare values.","Make a decision","Set score to 72. Print \"Pass\" if it is at least 50, otherwise print \"Try again\".","if score >= 50:"],
    loops:["Loops","A loop repeats instructions. for is useful when you know what you are going through; while repeats while a condition stays true.","range(5) produces 0, 1, 2, 3, 4. A while loop needs a condition that eventually becomes false.","Count to five","Use a for loop and range() to print the numbers 1 to 5.","for number in range(1, 6):"],
    functions:["Functions","A function is a reusable block of code. def creates it; parameters receive information; return sends a result back.","Defining a function does not run it. Call it by writing its name followed by parentheses.","Write a function","Create a function called double that returns a number multiplied by two. Print double(6).","def double(number):\n    return number * 2"],
    lists:["Lists","A list stores multiple items in order. Indexes start at zero, so the first item is devices[0].","Use append() to add an item. Use for to visit every item in a list.","Add a device","Create a list of three devices and loop through it, printing each one.","devices = [\"laptop\", \"router\", \"server\"]"],
    dictionaries:["Dictionaries","A dictionary stores values under keys. It is useful for related information such as a device hostname, IP address and status.","Read a value with device[\"hostname\"]. Keys are case-sensitive.","Read a record","Create a dictionary with a hostname key and print its value.","device = {\"hostname\": \"WEB-01\"}"],
    errors:["Debugging","Errors are part of programming. Read the last line of a traceback first: it names the exception and explains what went wrong. Then use the line number to find the code that caused it.","TypeError means an operation received the wrong type. ValueError means a value was unsuitable. NameError means a name is not defined. Fix one thing at a time, then run the program again.","Find and fix a bug","First type number = 10 and text = \"5\", then try print(number + text). Run it and read the TypeError. Fix the calculation by converting text to an integer, then run it again. Your final output should be 15.","Use int(text) inside the calculation: number + int(text)."]
  };
  // The editor is served from this site (static/vendor), so only the Python engine comes from a third party.
  // The Python engine (Pyodide) is too large to serve from here (about 14 MB), so it comes from jsDelivr, pinned:
  // the loader is checked against its hash (the same file as the npm release), and the page's security policy
  // (build.py PYODIDE_SRC) allows only this one versioned folder, not the whole CDN.
  const PYODIDE="https://cdn.jsdelivr.net/pyodide/v0.27.7/full/", PYODIDE_SRI="sha384-90so5tCKvl0xs9agU29IMKlAVzhfzFX7QO//YxQkRhJG58bBZrFN+2ZTRB026X5X";
  const CM="vendor/codemirror-5.65.16/";
  const addScript=src=>new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.onload=resolve;s.onerror=reject;document.head.appendChild(s);});
  const makeEditor = () => window.CodeMirror.fromTextArea($p("py-code"), {
    mode: "python", theme: "material-darker", lineNumbers: true, indentUnit: 4, tabSize: 4, indentWithTabs: false,
    matchBrackets: true, autoCloseBrackets: true, viewportMargin: Infinity,
    screenReaderLabel: "Python code editor. Tab indents; press Escape to leave the editor.",
    extraKeys: { "Ctrl-Enter": run, "Cmd-Enter": run, "Tab": cm => cm.replaceSelection("    ", "end"), "Esc": () => $p("py-run").focus() },
  });
  async function loadEditor() {
    const addStyle = href => new Promise((resolve, reject) => { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = href; l.onload = resolve; l.onerror = reject; document.head.appendChild(l); });
    await Promise.all([addStyle(CM + "lib/codemirror.min.css"), addStyle(CM + "theme/material-darker.min.css")]);
    if (!window.CodeMirror) {
      await addScript(CM + "lib/codemirror.min.js").catch(() => { throw new Error("The code editor could not load. You can still use the plain editor."); });
      await Promise.all(["mode/python/python.min.js", "addon/edit/matchbrackets.min.js", "addon/edit/closebrackets.min.js"].map(f => addScript(CM + f)));
    }
    editor = makeEditor();
  }
  function getCode(){return editor?editor.getValue():$p("py-code").value;}
  // Hint levels for the current exercise (PY_HELP): each press of the hint button shows one more, ending on the answer.
  function drawHelp(){
    const h=PY_HELP[current], pre=c=>`<pre class="py-help-code">${esc(c)}</pre>`;
    const parts=[helpLevel>=1?`<p><b>Hint 1 of 3.</b> ${esc(h.nudge)}</p>`:"",
      helpLevel>=2?`<p><b>Hint 2 of 3.</b> Fill in the blanks:</p>${pre(h.shape)}`:"",
      helpLevel>=3?`<p><b>The answer.</b> ${h.first?"First run the broken version and read its error:":""}</p>${h.first?pre(h.first)+'<button class="btn ghost" type="button" data-use="first">Put the broken version in the editor</button><p>Then fix it:</p>':""}${pre(h.answer)}<button class="btn ghost" type="button" data-use="answer">Put the answer in the editor</button>`:""];
    $p("py-help").innerHTML=parts.join("");
    const b=$p("py-hint");b.hidden=helpLevel>=3;b.textContent=helpLevel===0?"Show a hint":helpLevel===1?"Another hint":"Show me the answer";
  }
  function setCode(value){if(editor){editor.setValue(value);editor.clearHistory();}else $p("py-code").value=value;}
  function updateProgress() {
    const total = PY_TOPICS.length, count = pyDone(), percent = Math.round(count / total * 100);
    $p("py-progress-label").textContent = `${count} of ${total} steps complete`;
    $p("py-progress-count").textContent = percent + "%";
    $p("py-progress-fill").style.width = percent + "%";
    $p("py-topic-list").querySelectorAll("[data-topic]").forEach(button => {
      const done = !!(P.python || {})[button.dataset.topic];
      const status = button.querySelector(".py-topic-status");
      if (status) { status.textContent = done ? "✓" : "○"; status.setAttribute("aria-label", done ? "Completed" : "Not completed"); }
      button.classList.toggle("completed", done);
    });
    $p("py-next").hidden = count < total;
  }
  function choose(id) {
    current = id;
    if (id === "errors") debugSeen = false;
    const l = lessons[id];
    $p("py-count").textContent = "LESSON " + String(PY_TOPICS.findIndex(x => x[0] === id) + 1).padStart(2, "0") + " / 09";
    $p("py-title").textContent = l[0]; $p("py-desc").textContent = l[1]; $p("py-teach").textContent = l[2];
    $p("py-task-title").textContent = l[3]; $p("py-task").textContent = l[4];
    helpLevel = 0; drawHelp();
    $p("py-feedback").textContent = "";
    $p("py-code").value = ""; if (editor) setCode("");
    $p("py-output").textContent = "Your program output will appear here.";
    $p("py-topic-list").querySelectorAll("button").forEach(b => b.classList.toggle("active", b.dataset.topic === id));
    updateProgress();
  }
  async function runtime(){
    if(pyRuntime)return pyRuntime;
    if(pyLoading)return pyLoading;
    pyLoading=(async()=>{ $p("py-status").textContent="Downloading Python engine…";
      if(!window.loadPyodide){await new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=PYODIDE+"pyodide.js";s.integrity=PYODIDE_SRI;s.crossOrigin="anonymous";s.onload=resolve;s.onerror=()=>reject(new Error("Could not load Python engine. Check your connection and try again."));document.head.appendChild(s);});}
      pyRuntime=await loadPyodide({indexURL:PYODIDE});
      pyRuntime.setStdout({batched:s=>appendOutput(s)});pyRuntime.setStderr({batched:s=>appendOutput(s)});
      $p("py-status").textContent="Python ready · code runs in your browser";return pyRuntime;
    })().catch(e=>{$p("py-status").textContent="Python could not start";appendOutput(e.message);pyLoading=null;throw e;});
    return pyLoading;
  }
  function appendOutput(s){const o=$p("py-output");o.textContent+=(o.textContent==="Your program's output will appear here."?"": "")+s+"\n";o.scrollTop=o.scrollHeight;}
  async function run(){
    const code=getCode();lastRun=code;lastRunOk=false;lastInputValue="";if(editor)editor.eachLine(line=>editor.removeLineClass(line,"background","py-error-line"));$p("py-output").textContent="";$p("py-run").disabled=true;$p("py-run").textContent="Running…";
    try{const py=await runtime();py.setStdin({stdin:()=>{const value=window.prompt("Python input");lastInputValue=value===null?"":value;return value===null?null:value;}});py.globals.set("student_code",code);
      await py.runPythonAsync(`import sys
__pn_steps = 0
def __pn_guard(frame, event, arg):
    global __pn_steps
    if event == "line":
        __pn_steps += 1
        if __pn_steps > 30000:
            raise RuntimeError("Execution stopped: this program ran for too long (30,000 steps). Check your loop condition.")
    return __pn_guard
sys.settrace(__pn_guard)
try:
    exec(compile(student_code, "<student>", "exec"))
finally:
    sys.settrace(None)
`);lastRunOk=true;if(!$p("py-output").textContent)$p("py-output").textContent="Program finished with no output.";}
    catch(e){
      lastRunOk=false;
      const message=String(e);
      appendOutput(message);
      if(current==="errors"&&/TypeError/.test(message)&&/number\s*=\s*10/.test(code)&&/text\s*=\s*["']5["']/.test(code)&&/number\s*\+\s*text/.test(code)){debugSeen=true;$p("py-feedback").textContent="Good: you reproduced the TypeError. Convert the text to an integer, then run the corrected calculation.";}
      const match=message.match(/<student>.*line (\d+)/);
      if(match&&editor){const line=Math.max(0,Number(match[1])-1);editor.addLineClass(line,"background","py-error-line");editor.setCursor({line,ch:0});editor.focus();}
    }
    finally{$p("py-run").disabled=false;$p("py-run").textContent="▶ Run code";}
  }
  $p("py-topic-list").addEventListener("click", e => { const b = e.target.closest("[data-topic]"); if (b) choose(b.dataset.topic); });
  $p("py-run").addEventListener("click", run);
  $p("py-reset").addEventListener("click", () => { setCode(""); $p("py-feedback").textContent = "Editor cleared. Write your solution from the beginning."; });
  $p("py-clear").addEventListener("click", () => { $p("py-output").textContent = ""; });
  $p("py-hint").addEventListener("click", () => { helpLevel = Math.min(3, helpLevel + 1); drawHelp(); });
  $p("py-help").addEventListener("click", e => {
    const b = e.target.closest("[data-use]"); if (!b) return;
    const h = PY_HELP[current], broken = b.dataset.use === "first";
    setCode(broken ? h.first : h.answer);
    $p("py-feedback").textContent = broken ? "It's in the editor. Run it and read the error, then use the answer." : "It's in the editor. Run it, then check the exercise. Next time, try typing it.";
    (editor || $p("py-code")).focus();
  });
  $p("py-check").addEventListener("click", () => {
    const code = getCode(), output = $p("py-output").textContent, ran = lastRun === code && lastRunOk;
    const ok = pyCheck(current, { code, output, ran, inputValue: lastInputValue, debugSeen });
    $p("py-feedback").textContent = ok ? "Step complete. Your latest code ran and produced the expected result."
      : current === "errors" && !debugSeen ? "First run the broken calculation and inspect the TypeError. Then fix it and run the corrected code."
      : current === "errors" && !ran ? "Now correct the calculation and run it again."
      : ran ? "Not quite yet. Check the task, code and output, then try again."
      : "Run your latest code first, inspect the output, then check the exercise.";
    if (ok) {
      if (P.python[current]) saveP();
      else { P.python[current] = todayStr(); award(PY_XP, `Python workshop: ${lessons[current][0]}`); }
      updateProgress();
    }
  });
  // Open on the first lesson not yet done.
  choose((PY_TOPICS.find(([id]) => !(P.python || {})[id]) || PY_TOPICS[0])[0]);
  loadEditor().catch(e => { $p("py-status").textContent = "Python ready · basic editor mode"; appendOutput(e.message); });
  runtime().catch(() => {});
};
