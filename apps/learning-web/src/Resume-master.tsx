"use client";
import { Mail, Phone, Linkedin, Github, MapPin } from "lucide-react";
import type { ReactNode } from "react";

const INK = "#111827";
const BODY = "#1f2937";
const MUTED = "#4b5563";
const ACCENT = "#1e3a8a";
const RULE = "#9ca3af";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="no-break" style={{ padding: "10px 20px 6px 20px" }}>
      <h2
        style={{
          margin: "0 0 8px 0",
          paddingBottom: "3px",
          fontSize: "14px",
          fontWeight: "bold",
          letterSpacing: "1px",
          textTransform: "uppercase",
          color: ACCENT,
          borderBottom: `1.5px solid ${ACCENT}`,
        }}
      >
        {title}
      </h2>
      {children}
    </div>
  );
}

function Entry({
  title,
  right,
  sub,
  subRight,
  children,
}: {
  title: string;
  right?: string;
  sub?: string;
  subRight?: string;
  children?: ReactNode;
}) {
  return (
    <div className="no-break" style={{ marginBottom: "10px" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: "12px",
        }}
      >
        <h3
          style={{
            margin: 0,
            fontSize: "13px",
            fontWeight: "bold",
            color: INK,
          }}
        >
          {title}
        </h3>
        {right && (
          <span
            style={{ fontSize: "12px", color: MUTED, whiteSpace: "nowrap" }}
          >
            {right}
          </span>
        )}
      </div>
      {(sub || subRight) && (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: "12px",
          }}
        >
          <span style={{ fontSize: "12px", fontStyle: "italic", color: MUTED }}>
            {sub}
          </span>
          <span style={{ fontSize: "12px", fontStyle: "italic", color: MUTED }}>
            {subRight}
          </span>
        </div>
      )}
      {children}
    </div>
  );
}

function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul
      style={{
        margin: "4px 0 0 0",
        paddingLeft: "18px",
        fontSize: "12px",
        color: BODY,
        lineHeight: 1.45,
      }}
    >
      {items.map((item, i) => (
        <li key={i} style={{ marginBottom: "2px" }}>
          {item}
        </li>
      ))}
    </ul>
  );
}

function ContactItem({
  icon,
  text,
  href,
}: {
  icon: ReactNode;
  text: string;
  href?: string;
}) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "5px" }}>
      {icon}
      {href ? (
        <a href={href} target="_blank" rel="noreferrer">
          {text}
        </a>
      ) : (
        <span>{text}</span>
      )}
    </span>
  );
}

export default function Resume() {
  const skills: { label: string; items: string }[] = [
    {
      label: "Embedded Systems",
      items:
        "WCH CH32 series, ESP32, Arduino, STM32 (basic); bare-metal C, linker scripts, Makefile builds, peripheral driver development, flight-controller firmware (Rotorflight)",
    },
    {
      label: "Hardware Interfaces",
      items:
        "GPIO, UART, I2C, SPI, ADC, Timers, DMA, Interrupts, USB (VCP), DShot / bidirectional DShot, ExpressLRS (ELRS)",
    },
    {
      label: "Hardware Design",
      items:
        "Schematic capture, 2-layer/multi-layer PCB layout & routing, BOM preparation, board bring-up and debugging; EasyEDA, Altium Designer (learning), KiCad (basic)",
    },
    {
      label: "Programming",
      items:
        "C (proficient), Python, JavaScript / TypeScript; MATLAB (coursework); Java (coursework)",
    },
    {
      label: "Tools",
      items:
        "MounRiver Studio, VS Code, Arduino IDE, Git / GitHub, Rotorflight Configurator; web basics (React, Node.js, MongoDB)",
    },
  ];

  const projects = [
    {
      title: "Rotorflight Porting to CH32H417",
      meta: "2026 | Internship Project, WCH",
      points: [
        "Ported Rotorflight to the CH32H417 dual-core MCU using a Betaflight CH32 fork as reference; resolved toolchain, timer/DMA, ADC, SPI and USB enumeration issues in shared multi-MCU source files",
        "Wrote an ICM-40608 IMU driver, SPA-003 Barometer driver, and added Puya P25Q dataflash support; submitted a pull request to the official Rotorflight repository (code also on GitHub and the company repository)",
      ],
    },
    {
      title: "RISC-V Embedded AI System",
      meta: "2025 | Competition Project (First Prize)",
      points: [
        "Trained a Tensorflow Lite model and deployed it on a WCH RISC-V MCU using WCH SDKs and edge inference deployment",
        "Optimized memory usage to meet real-time constraints on resource-limited hardware",
      ],
    },
    {
      title: "Flight Controller Hardware Design",
      meta: "2026 | Internship Project, WCH",
      points: [
        "Designed a custom flight-controller PCB from schematic through component placement, routing, and BOM preparation.",
        "Debugged board bring-up issues involving the clock source and barometer assembly.",
        "Integrated the controller with an ESC, ELRS receiver, and RPM-sensor governor; configured PID parameters and validated the system through stable hover testing on a Goosky S1 helicopter.",
      ],
    },
    {
      title: "Compact ESC Design for Goosky S1",
      meta: "2026 | Internship Project, WCH",
      points: [
        "Designed a compact electronic speed controller to fit alongside the custom flight controller on the Goosky S1.",
        "Focus areas include PCB layout, component integration, motor-control interfaces, and mechanical packaging.",
      ],
    },
    {
      title: "ExpressLRS (ELRS) Hardware & RF Integration",
      meta: "2026 | Internship Project, WCH",
      points: [
        "Designed and implemented custom ExpressLRS receiver hardware integration interfacing over high-speed serial communication protocols for low-latency robotic and aerial control links.",
        "Optimized RF layout considerations and signal integrity for robust telemetry and remote command processing on custom drone platforms.",
      ],
    },

    {
      title:
        "Full-Stack Business Management Website & Chinese-Learning Website",
      meta: "Personal Projects",
      points: [
        <>
          Developed a full-stack website to manage a business:{" "}
          <a
            href="https://royalaquaticbd.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "underline", color: ACCENT }}
          >
            royalaquaticbd.com
          </a>
        </>,
        <>
          Developed a website for learning Chinese:{" "}
          <a
            href="https://hsk-academy.vercel.app"
            target="_blank"
            rel="noopener noreferrer"
            style={{ textDecoration: "underline", color: ACCENT }}
          >
            hsk-academy.vercel.app
          </a>
        </>,
      ],
    },
  ];

  return (
    <div style={{ background: "white" }}>
      <style>{`
        .no-break { page-break-inside: avoid; }
        .page-break { page-break-before: always; }
        @media print {
          .no-print { display: none; }
          body { background: white; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      <div
        id="resume-content"
        style={{
          maxWidth: "210mm",
          margin: "0 auto",
          background: "white",
          padding: "20px",
          fontFamily: "Georgia, 'Times New Roman', serif",
          color: BODY,
        }}
      >
        {/* Header */}
        <div
          className="no-break"
          style={{
            padding: "6px 20px 12px 20px",
            textAlign: "center",
            borderBottom: `2px solid ${INK}`,
          }}
        >
          <h1
            style={{
              margin: "0 0 4px 0",
              fontSize: "30px",
              fontWeight: "bold",
              letterSpacing: "1px",
              color: INK,
            }}
          >
            Muhammad Hamim
          </h1>
          <p style={{ margin: "0 0 10px 0", fontSize: "14px", color: MUTED }}>
            B.Sc. Electronics &amp; Information Engineering
          </p>
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "center",
              gap: "4px 18px",
              fontSize: "12px",
              color: BODY,
            }}
          >
            <ContactItem
              icon={<MapPin size={12} />}
              text="Nanjing, Jiangsu, China"
            />
            <ContactItem
              icon={<Mail size={12} />}
              text="muhammadhamim.me@outlook.com"
            />
            <ContactItem icon={<Phone size={12} />} text="+86 15952015392" />
            <ContactItem
              icon={<Linkedin size={12} />}
              text="linkedin.com/in/muhammadhamim01"
              href="https://www.linkedin.com/in/muhammadhamim01"
            />
            <ContactItem
              icon={<Github size={12} />}
              text="github.com/MuhammadHamim"
              href="https://github.com/MuhammadHamim"
            />
          </div>
        </div>

        {/* Summary */}
        <Section title="Research Interests & Summary">
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              lineHeight: 1.55,
              color: BODY,
            }}
          >
            Electronics and Information Engineering undergraduate at Nanjing
            University of Posts and Telecommunications (NJUPT), expected to
            graduate in June 2027, with a GPA of 4.34/5.00 and industry
            experience in embedded firmware development at WCH. Ported
            Rotorflight flight-control firmware to the CH32H417 dual-core RISC-V
            MCU, developed an IMU,Barometer,flash memory driver, and designed
            and validated a custom flight controller through helicopter flight
            testing and a compact ESC (Electronic Speed Controller).{" "}
            <strong>
              First Prize in the 2025 Embedded AI Development Challenge.
            </strong>{" "}
            Research interests include embedded firmware/hardware, real-time
            systems, hardware-software co-design, control theory and
            engineering, edge AI, and embedded control for robotics.
          </p>
        </Section>

        {/* Education */}
        <Section title="Education">
          <Entry
            title="Nanjing University of Posts and Telecommunications (NJUPT)"
            right="Nanjing, China"
            sub="Bachelor of Engineering in Electronics and Information Engineering"
            subRight="2023 – 2027 (Expected)"
          >
            <Bullets
              items={[
                <>
                  <strong>GPA: 4.34 / 5.00</strong> (after 6th semester)
                </>,
                <>
                  <strong>Relevant coursework:</strong> Microcontroller
                  Principles &amp; Interfaces, Embedded C Programming, Digital
                  Circuit &amp; Logic Design, Analog Electronic Circuits,
                  Digital Signal Processing, Signals and Systems, Principles of
                  Communication, Digital Image Processing, Computer Networks,
                  Probability and Statistics
                </>,
              ]}
            />
          </Entry>
        </Section>

        {/* Experience */}
        <Section title="Professional Experience">
          <Entry
            title="Product Development Engineer (Intern)"
            right="Jul 2026 – Present"
            sub="Nanjing Qinheng Microelectronics Co., Ltd. (WCH)"
            subRight="Nanjing, China"
          >
            <Bullets
              items={[
                <>
                  <strong>Firmware porting:</strong> Ported the open-source
                  Rotorflight helicopter flight-control firmware to the CH32H417
                  MCU, wrote the ICM-40608 IMU driver, Barometer SPA06-003
                  driver, and submitted a pull request to the official
                  Rotorflight repository
                </>,
                <>
                  <strong>Hardware design:</strong> Designed a custom flight
                  controller (schematic to PCB, BOM, board bring-up) and
                  validated it with stable hover flight on a Goosky S1
                  helicopter
                </>,
                <>
                  {" "}
                  Designed a compact ESC that mounts on the Goosky S1 together
                  with the custom flight controller
                </>,
                <>
                  Source Code and pull request:{" "}
                  <a
                    href="https://github.com/MuhammadHamim/rotorflight-firmware/tree/ch32-merge"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline", color: ACCENT }}
                  >
                    Source Code
                  </a>{" "}
                  |{" "}
                  <a
                    href="https://github.com/rotorflight/rotorflight-firmware/pull/509"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline", color: ACCENT }}
                  >
                    Pull Request
                  </a>
                </>,
              ]}
            />
          </Entry>
        </Section>

        {/* Honors */}
        <Section title="Honors & Awards">
          <Entry
            title="First Prize – 2025 Embedded AI Development Challenge (RISC-V)"
            right="2025"
            sub="Organized by Jiangsu Integrated Circuit Society & Nanjing Qinheng Microelectronics (WCH)"
          >
            <Bullets
              items={[
                "Trained and deployed a Tensorflow Lite model on a WCH RISC-V MCU using WCH SDKs and edge inference deployment",
              ]}
            />
          </Entry>
          <Entry
            title="National Third Prize – China College Students' Computer Design Competition (4C)"
            right="2025"
            sub="National Level"
          />
          <Entry title="Scholarships">
            <Bullets
              items={[
                "Nanjing Municipal Government Scholarship (3×: 2023, 2024, 2025) – academic and extracurricular excellence",
                "Jiangsu Provincial Government Scholarship (2026) – academic and extracurricular excellence",
                "NJUPT Individual Scholarship, Scientific Research Star category (2×, 2026)",
                "NJUPT Individual Scholarship (2025) – technical initiative beyond coursework",
              ]}
            />
          </Entry>
        </Section>

        {/* PAGE 2 STARTS HERE */}
        <div className="page-break" style={{ paddingTop: "80px" }}></div>

        {/* Skills */}
        <Section title="Technical Skills">
          <div style={{ fontSize: "12px", lineHeight: 1.45, color: BODY }}>
            {skills.map((s) => (
              <p key={s.label} style={{ margin: "0 0 4px 0" }}>
                <strong style={{ color: INK }}>{s.label}:</strong> {s.items}
              </p>
            ))}
          </div>
        </Section>

        {/* Projects */}
        <Section title="Selected Projects">
          {projects.map((p) => (
            <Entry key={p.title} title={p.title} right={p.meta}>
              <Bullets items={p.points} />
            </Entry>
          ))}
        </Section>

        {/* Languages */}
        <Section title="Languages">
          <p style={{ margin: 0, fontSize: "12px", color: BODY }}>
            <strong>Bengali:</strong> Native &nbsp;|&nbsp;{" "}
            <strong>English:</strong> Fluent &nbsp;|&nbsp;{" "}
            <strong>Chinese:</strong> Basic conversational (HSK 4 in
            preparation, exam targeted Nov 2026)
          </p>
        </Section>
      </div>
    </div>
  );
}
