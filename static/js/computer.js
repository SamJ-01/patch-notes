// Module 1: interactive desktop computer anatomy and assembly check.
// The diagram is an explanatory model, not a scale drawing. Real layouts vary by manufacturer.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;" }[c]));

export const PARTS = [
  {id:"motherboard",name:"Motherboard",short:"The main circuit board",group:"Foundation",job:"The motherboard holds the CPU, memory and expansion slots. Its circuits let the components communicate.",connects:"CPU socket, memory slots, storage connectors, expansion slots, power connectors and rear I/O.",example:"A desktop board might be ATX or micro-ATX. The case must support its size, and the PSU must fit the case and provide the required connectors.",fault:"A damaged board can stop the computer starting, cause missing devices or make several unrelated parts behave unpredictably."},
  {id:"cpu",name:"CPU",short:"Executes instructions",group:"Processing",job:"The central processing unit carries out program instructions and coordinates much of the computer's work.",connects:"It sits in a socket on the motherboard and needs a compatible socket, firmware support and a cooler.",example:"More cores can work on more tasks at once, but performance also depends on architecture, clock speed, cooling and workload.",fault:"A badly seated or overheating CPU can cause failed start-up checks, shutdowns or unstable performance."},
  {id:"ram",name:"RAM",short:"Short-term working memory",group:"Memory",job:"Random access memory holds the data and instructions the CPU is actively using. It is temporary: its contents are lost when power is removed.",connects:"Memory modules fit into DIMM slots. The motherboard and CPU determine the supported memory generation and configuration.",example:"More RAM lets a computer keep more active work ready. It does not make a slow processor faster by itself.",fault:"A faulty or incompatible module can cause memory errors, crashes or a computer that will not complete its start-up checks."},
  {id:"gpu",name:"GPU",short:"Creates graphics",group:"Processing",job:"A graphics processing unit calculates and renders images, video and 3D scenes. Some CPUs include graphics; demanding workloads may use a separate graphics card.",connects:"A dedicated graphics card usually fits into a PCI Express slot and may need extra power cables from the PSU.",example:"A gaming PC or workstation may use a dedicated GPU. An office PC may use graphics built into its CPU.",fault:"A graphics fault can cause no display, visual artefacts, driver errors or crashes under load."},
  {id:"storage",name:"SSD / HDD",short:"Keeps files when off",group:"Storage",job:"Storage keeps the operating system, applications and files when the computer is switched off. Unlike RAM, it is non-volatile.",connects:"An M.2 NVMe SSD fits into a compatible M.2 slot. A 2.5-inch SATA SSD or hard disk connects by a SATA data cable and power.",example:"An NVMe SSD is usually much faster than a mechanical hard disk. Capacity and speed are different measures.",fault:"A failing drive can make files unreadable, slow start-up or prevent the operating system from loading."},
  {id:"psu",name:"Power supply (PSU)",short:"Provides stable power",group:"Power",job:"The power supply unit converts mains electricity into the regulated DC power the computer's components need.",connects:"Cables supply the motherboard, CPU, storage and, where required, the graphics card.",example:"Wattage is not the only consideration. The PSU also needs the right connectors, suitable quality and enough capacity for the system.",fault:"An inadequate or failing PSU can cause random shutdowns, restarts or a system that does not power on."},
  {id:"cooling",name:"Cooling",short:"Moves heat away",group:"Thermal",job:"Fans and heatsinks move heat away from components. Thermal paste helps transfer heat from the CPU into its cooler.",connects:"The CPU cooler attaches above the CPU. Case fans move air through the case; their direction affects airflow.",example:"A common arrangement brings cool air in at the front and moves warm air out at the rear or top.",fault:"Poor cooling can make a CPU or GPU reduce its speed to protect itself, or shut down if temperatures become unsafe."},
  {id:"nic",name:"Network interface",short:"Connects to a network",group:"Connectivity",job:"A network interface controller lets the computer send and receive data over Ethernet or Wi-Fi.",connects:"It may be built into the motherboard or added as an expansion card. Ethernet uses a network port; Wi-Fi uses radio and antennas.",example:"A wired NIC might support 1 gigabit per second Ethernet. Actual speed also depends on the cable, switch and network.",fault:"A failed adapter, disabled interface or driver problem can leave the computer unable to connect."},
  {id:"ports",name:"Ports and connectors",short:"Connects external devices",group:"Connectivity",job:"Ports let external devices exchange data, video, audio or power with the computer.",connects:"Common examples include USB-A and USB-C, HDMI or DisplayPort, Ethernet, audio jacks and the power connector.",example:"A monitor may connect by HDMI or DisplayPort. A keyboard and mouse often use USB or wireless connections.",fault:"A damaged port, loose cable or unsupported connector can make a device fail to appear or produce no picture or sound."},
  {id:"case",name:"Case",short:"Holds and protects parts",group:"Structure",job:"The case holds components in place, protects them and provides room for airflow and cable routing.",connects:"Its size and mounting points must suit the motherboard, graphics card, cooler, storage and power supply.",example:"A compact case may not fit a long graphics card or a large CPU cooler, even if the motherboard fits.",fault:"Poor fit or blocked airflow can restrict cooling, obstruct connectors or make maintenance difficult."}
];

export const BOOT = [
  {title:"Power on",label:"Power supply",text:"Pressing the power button signals the motherboard to start the power-on sequence. The PSU supplies the voltages the components need.",note:"The button does not send electricity directly to the CPU. It requests that the system starts."},
  {title:"Firmware starts",label:"BIOS / UEFI",text:"The motherboard firmware runs first. UEFI is the modern standard; BIOS is often used as a familiar name for start-up firmware.",note:"Firmware is stored on a chip on the motherboard, so it is available before the operating system loads."},
  {title:"Hardware checks",label:"POST",text:"The Power-On Self-Test checks and initialises essential hardware such as the CPU, memory and graphics output.",note:"A failed check may produce a beep, diagnostic light or on-screen error. The exact signal depends on the motherboard."},
  {title:"Find a boot device",label:"Boot manager",text:"Firmware follows the configured boot order and starts a boot manager or bootloader from a selected device, commonly an SSD.",note:"If no usable boot device is found, the computer may show a No bootable device message."},
  {title:"Load the operating system",label:"Operating system",text:"The bootloader starts the operating system kernel. The OS initialises hardware, loads drivers and starts system services.",note:"The OS is loaded from storage into memory. The original files remain on the storage drive."},
  {title:"Ready to use",label:"Sign-in screen",text:"The system presents a sign-in screen or desktop. Applications can now run using the CPU, RAM, storage and other devices.",note:"A computer can be powered on without being ready to use. These stages happen in between."}
];

export const BUILD = [
  {id:"cpu",label:"CPU",slot:"CPU socket",why:"The CPU fits into a matching socket. The socket and motherboard firmware must support that processor."},
  {id:"ram",label:"RAM module",slot:"DIMM memory slot",why:"RAM modules fit into the motherboard's DIMM slots. Check the memory generation and supported configuration."},
  {id:"storage",label:"M.2 NVMe SSD",slot:"M.2 connector",why:"An M.2 NVMe drive fits into a compatible M.2 connector. Check the motherboard manual because not every M.2 slot supports every drive type."},
  {id:"gpu",label:"Graphics card",slot:"PCI Express x16 slot",why:"A dedicated graphics card normally fits into a PCI Express x16 slot and may also need power from the PSU."},
  {id:"psu",label:"Power cables",slot:"Motherboard power connectors",why:"The PSU connects to the motherboard using the correct main power and CPU power cables. Never force a connector."}
];

export const SYSTEM_LAYERS = [
  {id:"hardware",name:"Hardware",summary:"The physical parts you can touch.",examples:"CPU, RAM, SSD, motherboard, monitor and keyboard.",role:"Hardware provides the physical resources that software uses."},
  {id:"firmware",name:"Firmware",summary:"Low-level instructions stored inside a device.",examples:"Motherboard UEFI and firmware inside an SSD or network adapter.",role:"Firmware helps a device initialise and operate before or alongside the operating system."},
  {id:"operating-system",name:"Operating system",summary:"The main software that manages the computer.",examples:"Windows, macOS and Linux.",role:"The operating system manages memory, files, devices, security and the programs you run."},
  {id:"drivers",name:"Device drivers",summary:"Software that helps the operating system use hardware.",examples:"A graphics driver, printer driver or network adapter driver.",role:"A driver provides the instructions and interface the operating system needs to communicate with a particular device."},
  {id:"applications",name:"Applications and processes",summary:"Programs that help you do tasks.",examples:"A web browser, document editor or game. A running instance is a process.",role:"Applications use operating-system services and hardware resources to do useful work."}
];

export function part(id){return PARTS.find(p=>p.id===id)||PARTS[0];}
export function isBuildCorrect(slot,component){return BUILD.some(x=>x.id===component&&x.id===slot);}

export const SHOT = {
  src: "img/scenes/computer-anatomy.webp",
  width: 1440,
  height: 952,
  alt: "An open desktop case in a dark room. The motherboard, processor cooler, memory, graphics card, drive, power supply and fans are visible."
};
// The number sits off the part. `at` is the part. `label` is where the number is.
export const PINS = {
  motherboard: { at: [41, 25], label: [32, 11] },
  cpu: { at: [49, 33], label: [52, 16] },
  ram: { at: [61, 33], label: [66, 16] },
  gpu: { at: [44, 56], label: [8, 56] },
  storage: { at: [45, 48], label: [36, 44] },
  psu: { at: [40, 78], label: [8, 78] },
  cooling: { at: [28, 39], label: [8, 39] },
  nic: { at: [37, 39], label: [25, 50] },
  ports: { at: [82, 55], label: [93, 55] },
  case: { at: [21, 7], label: [8, 14] }
};
function shot() {
  const lines = PARTS.map(p => {
    const pin = PINS[p.id];
    return `<line data-part="${p.id}" x1="${pin.label[0]}" y1="${pin.label[1]}" x2="${pin.at[0]}" y2="${pin.at[1]}" />`;
  }).join("");
  const marks = PARTS.map((p, i) => {
    const pin = PINS[p.id];
    // The dot is a pointer shortcut to its number (the click is caught above): as a second button it doubled the tab stops.
    return `<span class="pc-dot" data-part="${p.id}" style="left:${pin.at[0]}%;top:${pin.at[1]}%" aria-hidden="true"></span>` +
      `<button type="button" class="pc-pin" data-part="${p.id}" style="left:${pin.label[0]}%;top:${pin.label[1]}%" aria-label="${esc(p.name)}"><span>${i + 1}</span></button>`;
  }).join("");
  return `<div class="pc-shot"><img src="${SHOT.src}" width="${SHOT.width}" height="${SHOT.height}" alt="${esc(SHOT.alt)}"><svg class="pc-lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines}</svg>${marks}</div>`;
}
export function mount(el){
 let selected="motherboard",mode="explore",bootStep=0,selectedBuildPart=null,placed={},buildFeedback="Select a component, then choose where it belongs.",buildComplete=false;
 el.innerHTML='<figure class="xpl xpl-computer">'+
 '<div class="pc-tabs row" role="group" aria-label="Computer activity"><button type="button" class="chip" data-mode="explore" aria-pressed="true">Explore the components</button><button type="button" class="chip" data-mode="startup" aria-pressed="false">Follow start-up</button><button type="button" class="chip" data-mode="build" aria-pressed="false">Build a PC</button></div>'+
 '<div class="pc-explore" id="pc-explore"><div class="pc-visual">'+shot()+'</div><div class="pc-part-list" role="group" aria-label="Computer components">'+PARTS.map((p,i)=>'<button type="button" class="pc-part" data-part="'+p.id+'" aria-pressed="'+(p.id===selected)+'"><span>'+(i+1)+'</span><b>'+esc(p.name)+'</b><small>'+esc(p.short)+'</small></button>').join('')+'</div><div class="pc-detail" id="pc-detail" aria-live="polite"></div></div>'+
 '<section class="pc-system-layers" aria-labelledby="pc-system-layers-title"><div><span class="eyebrow">From parts to programs</span><h3 id="pc-system-layers-title">Hardware, firmware and software</h3><p class="muted">The physical components are only one layer. Firmware and software tell the hardware what to do.</p></div><div class="pc-system-grid">' + SYSTEM_LAYERS.map(x=>'<article><b>'+esc(x.name)+'</b><strong>'+esc(x.summary)+'</strong><span>'+esc(x.examples)+'</span><p>'+esc(x.role)+'</p></article>').join('') + '</div></section><section class="pc-peripherals" aria-labelledby="pc-peripherals-title"><div><span class="eyebrow">Outside the case</span><h3 id="pc-peripherals-title">The devices you connect</h3><p class="muted">A computer also relies on external input and output devices. They connect through the ports, cables or wireless interfaces on the system.</p></div><div class="pc-peripheral-grid"><article><b>Monitor</b><span>Displays the computer output over HDMI, DisplayPort or USB-C.</span></article><article><b>Keyboard and mouse</b><span>Input devices used to enter text and control the pointer, usually over USB or Bluetooth.</span></article><article><b>Audio devices</b><span>Speakers, headsets and microphones provide sound output and input.</span></article><article><b>Other peripherals</b><span>Printers, webcams, external drives and USB accessories extend what the computer can do.</span></article></div></section>'+
 '<div class="pc-startup" id="pc-startup" hidden></div><div class="pc-build" id="pc-build" hidden></div><p class="muted xpl-foot">Teaching model only. Component positions and compatibility vary by manufacturer and model. Always check the system and motherboard manuals before buying or fitting parts.</p></figure>';
 const paint=()=>{const p=part(selected);el.querySelectorAll('.pc-pin,.pc-dot,.pc-part,.pc-lines line').forEach(n=>{const on=n.dataset.part===selected;n.classList.toggle('on',on);if(n.tagName==='BUTTON')n.setAttribute('aria-pressed',String(on));});el.querySelector('#pc-detail').innerHTML='<div class="pc-kicker"><span class="eyebrow">'+esc(p.group)+'</span><span class="eyebrow">'+(PARTS.indexOf(p)+1)+' of '+PARTS.length+'</span></div><h3>'+esc(p.name)+'</h3><p>'+esc(p.job)+'</p><div class="pc-fact"><b>Where it connects</b><p>'+esc(p.connects)+'</p></div><div class="pc-fact"><b>Real-world example</b><p>'+esc(p.example)+'</p></div><div class="pc-fault"><b>If it fails</b><p>'+esc(p.fault)+'</p></div>';};
 const showBoot=()=>{const x=BOOT[bootStep];el.querySelector("#pc-startup").innerHTML='<div class="pc-boot"><div class="eyebrow">Start-up sequence · Stage '+(bootStep+1)+' of '+BOOT.length+'</div><ol class="pc-boot-steps">'+BOOT.map((s,i)=>'<li><button type="button" data-boot="'+i+'" aria-current="'+(i===bootStep?'step':'false')+'"><span>'+(i+1)+'</span>'+esc(s.title)+'</button></li>').join('')+'</ol><section class="pc-boot-detail" aria-live="polite"><span class="eyebrow">'+esc(x.label)+'</span><h3>'+esc(x.title)+'</h3><p>'+esc(x.text)+'</p><div class="pc-fact"><b>What to remember</b><p>'+esc(x.note)+'</p></div></section><div class="row"><button type="button" class="btn ghost" data-boot-step="-1" '+(bootStep===0?'disabled':'')+'>‹ Previous</button><button type="button" class="btn brand" data-boot-step="1" '+(bootStep===BOOT.length-1?'disabled':'')+'>Next stage ›</button></div></div>';};
 const showBuild=()=>{
   const tray=BUILD.filter(x=>!placed[x.id]);
   const slots=BUILD.map(x=>'<button type="button" class="pc-slot '+(placed[x.id]?'filled':'')+'" data-slot="'+x.id+'" '+(placed[x.id]?'disabled':'')+'><span class="eyebrow">'+esc(x.slot)+'</span><b>'+(placed[x.id]?esc(placed[x.id]):'Empty connection')+'</b></button>').join('');
   el.querySelector('#pc-build').innerHTML='<div class="pc-question"><div class="eyebrow">Build challenge · Place each component</div><h3>Complete the motherboard connections</h3><p class="muted">Choose a component from the tray, then select the connection where it belongs. This simplified model teaches the connection points; real boards vary.</p><div class="pc-build-layout"><section class="pc-tray"><b>Component tray</b><div class="pc-options">'+tray.map(x=>'<button type="button" class="pc-option '+(selectedBuildPart===x.id?'selected':'')+'" data-build-part="'+x.id+'" aria-pressed="'+(selectedBuildPart===x.id)+'">'+esc(x.label)+'</button>').join('')+'</div></section><section class="pc-slots"><b>Motherboard connections</b>'+slots+'</section></div><div class="pc-feedback" id="pc-build-feedback" aria-live="polite">'+esc(buildFeedback)+'</div>'+(buildComplete?'<div class="pc-build-success"><b>Build challenge complete.</b><p>Each component is matched to its correct connection. Always check the motherboard manual before fitting real hardware.</p></div>':'')+'<button type="button" class="btn ghost" data-build-reset>Restart challenge</button></div>';
 };
 el.addEventListener('click',e=>{const tab=e.target.closest('[data-mode]');if(tab){mode=tab.dataset.mode;el.querySelector('#pc-explore').hidden=mode!=='explore';el.querySelector('#pc-startup').hidden=mode!=='startup';el.querySelector('#pc-build').hidden=mode!=='build';el.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));if(mode==='build')showBuild();if(mode==='startup')showBoot();return;}
 const p=e.target.closest('[data-part]');if(p){selected=p.dataset.part;paint();return;}
 const bs=e.target.closest("[data-boot]");if(bs){bootStep=Number(bs.dataset.boot);showBoot();return;}
 const bn=e.target.closest("[data-boot-step]");if(bn){bootStep=Math.max(0,Math.min(BOOT.length-1,bootStep+Number(bn.dataset.bootStep)));showBoot();return;}
 const component=e.target.closest('[data-build-part]');if(component){selectedBuildPart=component.dataset.buildPart;buildFeedback=BUILD.find(x=>x.id===selectedBuildPart).label+" selected. Now choose its connection.";showBuild();return;}
 const slot=e.target.closest('[data-slot]');if(slot&&!buildComplete){if(!selectedBuildPart){buildFeedback="Choose a component from the tray first.";showBuild();return;}if(isBuildCorrect(slot.dataset.slot,selectedBuildPart)){placed[slot.dataset.slot]=BUILD.find(x=>x.id===selectedBuildPart).label;buildFeedback=BUILD.find(x=>x.id===selectedBuildPart).why;selectedBuildPart=null;buildComplete=BUILD.every(x=>placed[x.id]);showBuild();}else{buildFeedback="That component does not belong in this connection. "+BUILD.find(x=>x.id===selectedBuildPart).why;showBuild();}return;}
 const reset=e.target.closest('[data-build-reset]');if(reset){selectedBuildPart=null;placed={};buildFeedback="Select a component, then choose where it belongs.";buildComplete=false;showBuild();return;}});
 el.addEventListener('keydown',e=>{const n=e.target.closest?.('.pc-hot');if(n&&(e.key==='Enter'||e.key===' ')){e.preventDefault();selected=n.dataset.part;paint();}});
 paint();
}
