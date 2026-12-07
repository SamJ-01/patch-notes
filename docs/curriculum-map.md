# Lesson curriculum map

**Purpose:** record the first pass at assigning all existing lessons to clearer subject categories and ordering them for progressive learning. This is a curriculum map, not a claim that all lesson content has already been rewritten.

**Review rule:** a category is a subject area, not a prerequisite chain. The Network Engineer pathway supplies the continuous networking journey; other career and exam routes can reuse lessons in their own order.

## Category order and lesson sequence

### 1. IT foundations

1. `computer-anatomy` · Inside a computer: the parts and how they work together
2. `linux` · Linux command line

### 2. Networking

1. `networking` · Networking basics
2. `wireless` · Wi-Fi & wireless security
3. `network-modern` · Modern networks: IPv6, SDN and zero trust
4. `network-ops` · Running a network

### 3. Security foundations

1. `cia-triad` · The CIA triad
2. `security-controls` · Security controls
3. `identity` · Passwords, MFA & passkeys
4. `encryption` · Encryption & hashing
5. `certificates` · Certificates & PKI

### 4. Threats & attacks

1. `attack-models` · How attacks are modelled
2. `phishing` · Phishing & social engineering
3. `malware` · Malware families
4. `ransomware` · Ransomware
5. `ddos` · DDoS attacks
6. `zero-day` · Zero-days
7. `supply-chain` · Supply chain attacks
8. `nation-state` · Nation-state hackers (APTs)
9. `iot-ot` · IoT & industrial systems
10. `ai-security` · AI & security
11. `data-breach` · Data breaches

### 5. Defence & operations

1. `vuln-management` · Vulnerabilities & patching
2. `cloud` · Cloud security
3. `soc` · The SOC, SIEM & logs
4. `incident-response` · Incident response

### 6. Web & application security

1. `web-sqli` · SQL injection
2. `web-xss` · Cross-site scripting (XSS)
3. `web-access` · Broken access control & IDOR

### 7. Governance & risk

1. `risk` · Risk, simply
2. `frameworks` · Security frameworks: NIST CSF, ISO 27001, CIS & Cyber Essentials
3. `law` · The law and compliance

### 8. Security investigations

1. `osint` · OSINT

## First-pass placement rationale

- **IT foundations:** computer components and operating-system command-line skills are useful before specialist infrastructure or security work.
- **Networking:** begin with the basic purpose of a network, then wireless access, modern network architecture and day-to-day network operations. The deeper Network Engineer sequence is in `content/paths.json`.
- **Security foundations:** establish security goals and controls, then identity, cryptography and trust.
- **Threats & attacks:** introduce attack thinking before individual attack types, then move from common user and endpoint threats to infrastructure, emerging threats and their consequences.
- **Defence & operations:** vulnerability management, cloud defence, security monitoring and incident response.
- **Web & application security:** group the three web application lessons together in a sensible progression from injection to scripting to access-control failures.
- **Governance & risk:** understand risk first, then frameworks used to manage it, then the legal duties around it.
- **Security investigations:** OSINT remains a distinct investigative skill rather than being mislabelled as a threat or a defence.

## Networking journey ownership

The Network Engineer path is the primary home for the progressive networking journey. It reuses the existing networking lesson and labs, then adds wireless, segmentation, modern networks and operational troubleshooting in a deliberate sequence. The Network+ path remains exam-oriented and should be reviewed separately against its objectives, not treated as the career journey.

## What remains for subsequent passes

1. Review the actual content of each lesson against its new category and its position in the sequence. Update wording, examples and cross-links where a lesson still assumes knowledge introduced later.
2. Audit all 149 labs against the new categories and pathway stages. Correct miscategorised labs and distinguish foundations, configuration, security and diagnosis.
3. Re-sequence the Network+ exam route against the official objective map without letting exam order dictate the beginner journey.
4. Add the missing practical bridges identified in `docs/networking-learning-journey.md`, prioritising switch MAC learning, normal ARP and the first routed packet.
5. Review cross-path dependencies so IT Support, SOC, Penetration Testing, Cloud Security and GRC still have the right prerequisites and progression.
