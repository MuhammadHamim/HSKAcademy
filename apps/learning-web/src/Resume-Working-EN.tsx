"use client";
import {
  Mail,
  Phone,
  Linkedin,
  Github,
  MapPin,
  Award,
  Briefcase,
  GraduationCap,
  Code,
  Wrench,
} from "lucide-react";

export default function Resume() {
  return (
    <div
      style={{
        background: "white",
      }}
    >
      <style>{`
        .no-break { page-break-inside: avoid; }
        .page-break { page-break-before: always; }
        @media print {
          .no-print { display: none; }
          body { background: white; }
        }
      `}</style>

      {/* Resume Content */}
      <div
        id="resume-content"
        style={{
          maxWidth: "210mm",
          margin: "0 auto",
          background: "white",
          padding: "20px",
        }}
      >
        {/* Header */}
        <div
          className="no-break"
          style={{
            background: "linear-gradient(90deg, #2563eb, #4f46e5)",
            color: "white",
            padding: "20px",
            marginBottom: "0",
            borderRadius: "8px 8px 0 0",
          }}
        >
          <h1
            style={{
              margin: "0 0 8px 0",
              fontSize: "36px",
              fontWeight: "bold",
            }}
          >
            Muhammad Hamim
          </h1>
          <p style={{ margin: "0 0 20px 0", fontSize: "18px", opacity: 0.9 }}>
            Electronics & Information Engineering Undergraduate
          </p>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "8px",
              fontSize: "13px",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <MapPin size={12} />
              <span>Nanjing, Jiangsu, China</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Mail size={12} />
              <span>muhammadhamim.me@outlook.com</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Phone size={12} />
              <span>+86 15952015392</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Linkedin size={12} />
              <span>linkedin.com/in/muhammadhamim01</span>
            </div>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "6px",
                gridColumn: "1 / -1",
              }}
            >
              <Github size={12} />
              <span>github.com/MuhammadHamim</span>
            </div>
          </div>
        </div>

        {/* Professional Summary */}
        <div
          className="no-break"
          style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <Briefcase size={18} style={{ color: "#2563eb" }} />
            <h2
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Professional Summary
            </h2>
          </div>
          <p
            style={{
              margin: 0,
              fontSize: "14px",
              lineHeight: "1.6",
              color: "#334155",
            }}
          >
            Electronics and Information Engineering undergraduate at Nanjing University of Posts and Telecommunications (NJUPT) with a focus on Embedded Systems and AIoT. 
            {" "}<strong>
               Winner of the First Prize in the 2025 RISC-V Embedded AI
              Development Challenge using WCH hardware.
            </strong>{" "}
            Experienced in application development for microcontrollers (C, Arduino IDE, ESP32) and integrating hardware with modern full-stack web technologies (JavaScript, React, Node.js). Passionate about Edge AI, open-source hardware, and building intelligent end-to-end IoT prototypes.
          </p>
        </div>

        {/* Education */}
        <div
          className="no-break"
          style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <GraduationCap size={18} style={{ color: "#2563eb" }} />
            <h2
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Education
            </h2>
          </div>
          <h3
            style={{
              margin: "0 0 4px 0",
              fontSize: "16px",
              fontWeight: "600",
              color: "#1e293b",
            }}
          >
            Bachelor of Engineering in Electronics Information Engineering
          </h3>
          <p
            style={{
              margin: "0 0 4px 0",
              fontSize: "14px",
              fontWeight: "500",
              color: "#2563eb",
            }}
          >
            Nanjing University of Posts and Telecommunications (NJUPT)
          </p>
          <p
            style={{ margin: "0 0 12px 0", fontSize: "13px", color: "#64748b" }}
          >
            Nanjing, China | 2023 – 2027 (Expected)
          </p>
          <div
            style={{
              background: "#f8fafc",
              padding: "16px",
              borderRadius: "6px",
            }}
          >
            <p
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Relevant Coursework:
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[
                "Microcontroller Principles & Interfaces",
                "Digital Circuit & Logic Design",
                "Embedded C Programming",
                "Digital Signal Processing (DSP)",
                "Signals and Systems",
                "Analog Electronic Circuits",
                "Principle of Communication",
                "Probability Statistics",
                "Digital Image Processing",
                "Computer Networks",
              ].map((course) => (
                <span
                  key={course}
                  style={{
                    background: "white",
                    border: "1px solid #cbd5e1",
                    padding: "4px 12px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    color: "#334155",
                  }}
                >
                  {course}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Honors & Awards */}
        <div
          className="no-break"
          style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <Award size={18} style={{ color: "#2563eb" }} />
            <h2
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Honors & Awards
            </h2>
          </div>
          <div
            style={{
              borderLeft: "4px solid #eab308",
              paddingLeft: "16px",
              marginBottom: "16px",
            }}
          >
            <h3
              style={{
                margin: "0 0 4px 0",
                fontSize: "15px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              First Prize – 2025 RISC-V Embedded AI Development Challenge
            </h3>
            <p
              style={{
                margin: "0 0 8px 0",
                fontSize: "11px",
                color: "#64748b",
              }}
            >
              Organized by: Jiangsu Integrated Circuit Society & Nanjing Qinheng
              Microcontroller Co. Ltd.
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: "20px",
                fontSize: "12px",
                color: "#334155",
                lineHeight: "1.5",
              }}
            >
              <li>
                Awarded top honors for designing a high-efficiency Embedded AI
                solution using WCH RISC-V architecture
              </li>
              <li>
                Demonstrated proficiency in utilizing WCH SDKs and deploying
                edge inference models
              </li>
            </ul>
          </div>
          <div style={{ borderLeft: "4px solid #f97316", paddingLeft: "16px" }}>
            <h3
              style={{
                margin: "0 0 4px 0",
                fontSize: "15px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Third Prize – 2025 National Computer Design Competition
            </h3>
            <p
              style={{
                margin: "0 0 8px 0",
                fontSize: "11px",
                color: "#64748b",
              }}
            >
              National Level Award
            </p>
            <ul
              style={{
                margin: 0,
                paddingLeft: "20px",
                fontSize: "12px",
                color: "#334155",
              }}
            >
              <li>
                Recognized for excellence in system design and technical
                implementation
              </li>
            </ul>
          </div>
        </div>

        {/* PAGE 2 STARTS HERE */}
        <div className="page-break"></div>

        {/* Technical Skills */}
        <div
          className="no-break"
          style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <Wrench size={18} style={{ color: "#2563eb" }} />
            <h2
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Technical Skills
            </h2>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <h3
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Embedded Systems
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[
                "RISC-V Architecture",
                "WCH MCUs",
                "ESP32",
                "Arduino",
                "STM32(Basic)"
              ].map((skill) => (
                <span
                  key={skill}
                  style={{
                    background: "#dbeafe",
                    color: "#1e40af",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    fontWeight: "500",
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <h3
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Programming Languages
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {["C", "JavaScript", "TypeScript", "Python"].map(
                (skill) => (
                  <span
                    key={skill}
                    style={{
                      background: "#dcfce7",
                      color: "#166534",
                      padding: "6px 12px",
                      borderRadius: "20px",
                      fontSize: "11px",
                      fontWeight: "500",
                    }}
                  >
                    {skill}
                  </span>
                )
              )}
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <h3
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Web & IoT Stack
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[
                "React.js",
                "Redux",
                "Node.js",
                "Express.js",
                "MongoDB",
                "Mongoose",
                "REST APIs",
              ].map((skill) => (
                <span
                  key={skill}
                  style={{
                    background: "#f3e8ff",
                    color: "#6b21a8",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    fontWeight: "500",
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div style={{ marginBottom: "16px" }}>
            <h3
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Hardware Interfaces
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {["GPIO", "UART", "I2C", "SPI", "ADC", "Timers"].map((skill) => (
                <span
                  key={skill}
                  style={{
                    background: "#ffedd5",
                    color: "#9a3412",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    fontWeight: "500",
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>

          <div>
            <h3
              style={{
                margin: "0 0 8px 0",
                fontSize: "13px",
                fontWeight: "600",
                color: "#1e293b",
              }}
            >
              Tools & Workflow
            </h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {[
                "VS Code",
                "Arduino IDE","EasyEDA","KiCad(basic)",
                "MounRiver Studio",
                "Git/GitHub",
                
              ].map((skill) => (
                <span
                  key={skill}
                  style={{
                    background: "#fce7f3",
                    color: "#9f1239",
                    padding: "6px 12px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    fontWeight: "500",
                  }}
                >
                  {skill}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Key Projects */}
        <div
          className="no-break"
          style={{ padding: "20px", borderBottom: "1px solid #e5e7eb" }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              marginBottom: "12px",
            }}
          >
            <Code size={18} style={{ color: "#2563eb" }} />
            <h2
              style={{
                margin: 0,
                fontSize: "22px",
                fontWeight: "bold",
                color: "#1e293b",
              }}
            >
              Key Projects
            </h2>
          </div>

          {[
            {
              title: "RISC-V Embedded AI System (Competition Project)",
              color: "#2563eb",
              points: [
                "Developed a functional embedded AI application on the WCH RISC-V evaluation board",
                "Engineered firmware in C to handle sensor data acquisition and AI inference",
                "Optimized memory usage for real-time performance on resource-constrained hardware",
              ],
            },
            {
              title: "IoT Environmental Monitoring System",
              color: "#16a34a",
              points: [
                "Designed embedded system using ESP32 to monitor temperature/humidity",
                "Integrated DHT sensors with real-time OLED/LCD visualization",
                "Programmed firmware for accurate sensor reading and efficient data updates",
              ],
            },
            {
              title: "Smart LED Control System",
              color: "#9333ea",
              points: [
                "Developed wireless lighting control using ESP32 microcontroller",
                "Implemented Wi-Fi connectivity to toggle LED states remotely",
              ],
            },
            {
              title: "Mobile Controlled Robotic Car",
              color: "#ea580c",
              points: [
                "Built mobile-controlled vehicle using Arduino/ESP32 and L298N motor drivers",
                "Developed control logic for Bluetooth/Wi-Fi directional navigation",
              ],
            },
          ].map((project) => (
            <div
              key={project.title}
              className="no-break"
              style={{
                borderLeft: `4px solid ${project.color}`,
                paddingLeft: "16px",
                marginBottom: "16px",
              }}
            >
              <h3
                style={{
                  margin: "0 0 8px 0",
                  fontSize: "14px",
                  fontWeight: "600",
                  color: "#1e293b",
                }}
              >
                {project.title}
              </h3>
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "20px",
                  fontSize: "12px",
                  color: "#334155",
                  lineHeight: "1.5",
                }}
              >
                {project.points.map((point, i) => (
                  <li key={i}>{point}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        {/* Languages */}
        <div style={{ padding: "20px", paddingBottom: "40px" }}>
          <h2
            style={{
              margin: "0 0 12px 0",
              fontSize: "22px",
              fontWeight: "bold",
              color: "#1e293b",
            }}
          >
            Languages
          </h2>
          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            {[
              { lang: "English", level: "Fluent" },
              { lang: "Chinese", level: "Basic Conversational" },
              { lang: "Bengali", level: "Native" },
            ].map((item) => (
              <div
                key={item.lang}
                style={{
                  background: "#f1f5f9",
                  padding: "8px 16px",
                  borderRadius: "20px",
                }}
              >
                <span
                  style={{
                    fontWeight: "600",
                    color: "#334155",
                    fontSize: "13px",
                  }}
                >
                  {item.lang}:
                </span>{" "}
                <span style={{ color: "#64748b", fontSize: "13px" }}>
                  {item.level}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
