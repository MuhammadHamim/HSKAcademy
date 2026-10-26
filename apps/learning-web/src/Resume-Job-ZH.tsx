"use client";
import { Mail, Phone, Linkedin, Github, MapPin, MessageCircle } from "lucide-react";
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
      <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
        <h3 style={{ margin: 0, fontSize: "13px", fontWeight: "bold", color: INK }}>
          {title}
        </h3>
        {right && (
          <span style={{ fontSize: "12px", color: MUTED, whiteSpace: "nowrap" }}>{right}</span>
        )}
      </div>
      {(sub || subRight) && (
        <div style={{ display: "flex", justifyContent: "space-between", gap: "12px" }}>
          <span style={{ fontSize: "12px", fontStyle: "italic", color: MUTED }}>{sub}</span>
          <span style={{ fontSize: "12px", fontStyle: "italic", color: MUTED }}>{subRight}</span>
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
  const content = (
    <>
      {icon}
      <span>{text}</span>
    </>
  );
  const style = { display: "inline-flex", alignItems: "center", gap: "5px" } as const;
  if (href) {
    return (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        style={{ ...style, color: "inherit", textDecoration: "none" }}
      >
        {content}
      </a>
    );
  }
  return <span style={style}>{content}</span>;
}

export default function Resume() {
  const skills: { label: string; items: string }[] = [
    {
      label: "嵌入式系统",
      items:
        "WCH CH32 系列、ESP32、Arduino、STM32（基础）；裸机 C 开发、链接脚本、Makefile 构建、外设驱动开发、飞控固件（Rotorflight）",
    },
    {
      label: "硬件接口",
      items: "GPIO, UART, I2C, SPI, ADC, Timers, DMA, Interrupts, USB (VCP), DShot / bidirectional DShot",
    },
    {
      label: "硬件设计",
      items: "原理图设计、双层/多层 PCB 布局与布线、BOM 整理、板级调试与问题定位；EasyEDA、Altium Designer（学习中）、KiCad（基础）",
    },
    {
      label: "编程语言",
      items: "C（熟练）、Python、JavaScript / TypeScript；MATLAB（课程）；Java（课程）",
    },
    {
      label: "工具",
      items: "MounRiver Studio、VS Code、Arduino IDE、Git / GitHub、Rotorflight Configurator；Web 基础（React、Node.js、MongoDB）",
    },
  ];

  const projects = [
    {
      title: "Rotorflight 飞控固件移植至 CH32H417",
      meta: "2026 | 实习项目，WCH",
      points: [
        "以 Betaflight CH32 分支为参考，将 Rotorflight 移植到 CH32H417 双核 MCU；解决了多 MCU 共用源文件中的工具链、定时器/DMA、ADC、SPI 及 USB 枚举等问题",
        "编写 ICM-40608 IMU 驱动、SPA-003 气压计驱动，并增加 Puya P25Q 数据闪存支持；向 Rotorflight 官方仓库提交 Pull Request（代码同时托管于 GitHub 及公司仓库）",
      ],
    },
    {
      title: "飞控硬件设计",
      meta: "2026 | 实习项目，WCH",
      points: [
        "完成定制飞控 PCB 的全流程设计，包括原理图、元器件布局、布线及 BOM 整理。",
        "排查并解决板级调试问题，涉及时钟源与气压计焊接装配。",
        "将飞控与电调（ESC）、ELRS 接收机及转速传感器调速器集成；配置 PID 参数，并在 Goosky S1 直升机上完成稳定悬停测试验证。",
      ],
    },
    {
      title: "Goosky S1 紧凑型电调（ESC）设计",
      meta: "2026 | 实习项目，WCH",
      points: [
        "完成可与定制飞控一同安装在 Goosky S1 上的紧凑型电子调速器设计。",
        "涵盖 PCB 布局、元器件集成、电机控制接口及结构封装。",
      ],
    },
    {
      title: "RISC-V 嵌入式 AI 系统",
      meta: "2025 | 竞赛项目（一等奖）",
      points: [
        "训练 Tensorflow Lite 模型，并基于 WCH SDK 及边缘推理部署方案将其部署到 WCH RISC-V MCU 上",
        "优化内存占用，满足资源受限硬件上的实时性要求",
      ],
    },
    {
      title: "全栈企业管理网站与中文学习网站",
      meta: "个人项目",
      points: [
        "开发了一个用于管理家族生意的全栈网站，以及一个中文学习网站",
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
          fontFamily:
            "Georgia, 'Times New Roman', 'Songti SC', 'SimSun', 'Noto Serif CJK SC', 'Source Han Serif SC', serif",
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
            电子信息工程专业 本科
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
              text="中国江苏省南京市"
            />
            <ContactItem
              icon={<Mail size={12} />}
              text="muhammadhamim.me@outlook.com"
            />
            <ContactItem icon={<Phone size={12} />} text="+86 15952015392" />
            <ContactItem
              icon={<MessageCircle size={12} />}
              text="微信：Hamim0"
            />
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
        <Section title="求职意向与个人简介">
          <p
            style={{
              margin: 0,
              fontSize: "12px",
              lineHeight: 1.55,
              color: BODY,
            }}
          >
            <strong>求职意向：嵌入式固件 / 硬件开发工程师（实习 / 全职）。</strong>
            南京邮电大学电子信息工程专业本科生，预计 2027 年毕业，GPA 4.34/5.00，
            目前在南京沁恒微电子股份有限公司（WCH）担任产品开发工程师（实习），
            具备嵌入式固件开发与硬件设计的一线实战经验。
            负责将 Rotorflight 飞控固件移植到 CH32H417 双核 RISC-V MCU，
            编写 IMU 与气压计驱动，并向官方仓库提交 Pull Request；
            同时设计定制飞控 PCB，通过直升机悬停飞行测试完成验证，并设计了紧凑型电调（ESC）。{" "}
            <strong>荣获 2025 年嵌入式 AI 开发挑战赛一等奖。</strong>{" "}
            熟练使用 C 语言，能够独立完成从原理图、PCB 到固件调试的开发流程，
            期望在嵌入式系统、实时控制及机器人相关岗位上持续创造价值。
          </p>
        </Section>

        {/* Education */}
        <Section title="教育背景">
          <Entry
            title="南京邮电大学（NJUPT）"
            right="中国 南京"
            sub="工学学士，电子信息工程"
            subRight="2023 – 2027（预计毕业）"
          >
            <Bullets
              items={[
                <>
                  <strong>GPA：4.34 / 5.00</strong>（截至第 6 学期）
                </>,
                <>
                  <strong>相关课程：</strong>单片机原理与接口、嵌入式 C 语言编程、
                  数字电路与逻辑设计、模拟电子电路、数字信号处理、信号与系统、
                  通信原理、数字图像处理、计算机网络、概率论与数理统计
                </>,
              ]}
            />
          </Entry>
        </Section>

        {/* Experience */}
        <Section title="工作经历">
          <Entry
            title="产品开发工程师（实习）"
            right="2026 年 7 月 – 至今"
            sub="南京沁恒微电子股份有限公司（WCH）"
            subRight="中国 南京"
          >
            <Bullets
              items={[
                <>
                  <strong>固件移植：</strong>将开源 Rotorflight 直升机飞控固件移植到
                  CH32H417 MCU，编写 ICM-40608 IMU 驱动及 SPA06-003 气压计驱动，
                  并向 Rotorflight 官方仓库提交 Pull Request
                </>,
                <>
                  <strong>硬件设计：</strong>设计定制飞控（原理图到 PCB、BOM、板级调试），
                  并在 Goosky S1 直升机上完成稳定悬停飞行验证
                </>,
                <>
                  {" "}
                  设计了可与定制飞控一同安装在 Goosky S1 上的紧凑型电调（ESC）
                </>,
                <>
                  源代码与 Pull Request：{" "}
                  <a
                    href="https://github.com/MuhammadHamim/rotorflight-firmware/tree/ch32-merge"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ textDecoration: "underline", color: ACCENT }}
                  >
                    源代码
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
        <Section title="荣誉与奖项">
          <Entry
            title="一等奖 – 2025 年嵌入式 AI 开发挑战赛（RISC-V）"
            right="2025"
            sub="主办方：江苏省集成电路学会、南京沁恒微电子股份有限公司（WCH）"
          >
            <Bullets
              items={[
                "训练 Tensorflow Lite 模型，并基于 WCH SDK 及边缘推理部署方案将其部署到 WCH RISC-V MCU 上",
              ]}
            />
          </Entry>
          <Entry
            title="国家级三等奖 – 中国大学生计算机设计大赛（4C）"
            right="2025"
            sub="国家级"
          />
          <Entry title="奖学金">
            <Bullets
              items={[
                "南京市政府奖学金（3 次：2023、2024、2025）– 学业与课外表现优异",
                "江苏省政府奖学金（2026）– 学业与课外表现优异",
                "南京邮电大学个人奖学金，“科研之星”类别（2 次，2026）",
                "南京邮电大学个人奖学金（2025）– 课程之外的技术主动性",
              ]}
            />
          </Entry>
        </Section>

        {/* PAGE 2 STARTS HERE */}
        <div className="page-break" style={{ paddingTop: "80px" }}></div>

        {/* Skills */}
        <Section title="专业技能">
          <div style={{ fontSize: "12px", lineHeight: 1.45, color: BODY }}>
            {skills.map((s) => (
              <p key={s.label} style={{ margin: "0 0 4px 0" }}>
                <strong style={{ color: INK }}>{s.label}：</strong> {s.items}
              </p>
            ))}
          </div>
        </Section>

        {/* Projects */}
        <Section title="主要项目">
          {projects.map((p) => (
            <Entry key={p.title} title={p.title} right={p.meta}>
              <Bullets items={p.points} />
            </Entry>
          ))}
        </Section>

        {/* Languages */}
        <Section title="语言能力">
          <p style={{ margin: 0, fontSize: "12px", color: BODY }}>
            <strong>孟加拉语：</strong>母语 &nbsp;|&nbsp;{" "}
            <strong>英语：</strong>流利 &nbsp;|&nbsp;{" "}
            <strong>汉语：</strong>基础会话（HSK 4 备考中，计划 2026 年 11 月参加考试）
          </p>
        </Section>
      </div>
    </div>
  );
}
