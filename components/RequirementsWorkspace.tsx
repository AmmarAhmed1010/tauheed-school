"use client";

import { useState } from "react";
import { AppWindow, Smartphone, ClipboardList, ShieldCheck, Layers } from "lucide-react";

const sections = [
  {
    name: "Shared application", icon: Layers, label: "Next.js · React · TypeScript",
    items: [
      "Support School Admin, IT, Teacher and Parent workflows for admissions, attendance, fees, homework, exams, library loans, requests, notices and result cards.",
      "Keep Excel marks validation and result publication rules. Parents see only their linked children's published results.",
      "Seed fictional records and retain local changes across restarts and normal updates.",
      "Bundle the static application for offline use and clearly label the demo.",
    ],
  },
  {
    name: "Windows", icon: AppWindow, label: "Tauri 2",
    items: [
      "Ship an installable .exe or .msi with a Windows system webview.",
      "Support keyboard and mouse use for registers, tables and forms.",
      "Verify Excel downloads and imports, PDF exports, and printing of result cards and fee vouchers.",
      "Test a fresh installation, save an attendance or marks change, and verify it after relaunch.",
    ],
  },
  {
    name: "Android", icon: Smartphone, label: "Capacitor · Android Studio",
    items: [
      "Build a signed Android App Bundle for Google Play with a stable application ID.",
      "Provide touch-friendly navigation and forms, including Android Back support.",
      "Select Excel marks through the file picker and save or share PDF and Excel exports.",
      "Test on a physical device for fresh install, relaunch, file handling and offline use.",
    ],
  },
  {
    name: "Release", icon: ShieldCheck, label: "Acceptance checklist",
    items: [
      "Pass the existing checks and shared static build.",
      "Verify Windows persistence after relaunch.",
      "Verify Android sign-in, published results, PDF sharing and persistence after an update through a Play test track.",
      "Complete Play testing, store listing, app access, content rating, target audience, privacy policy and Data safety declarations.",
      "Verify the required Android target API and complete the production rollout.",
    ],
  },
];

export function RequirementsWorkspace() {
  const [filter, setFilter] = useState("All");
  return (
    <section className="requirements-workspace" aria-label="Project requirements">
      <div className="requirements-intro">
        <span className="requirements-intro-icon"><ClipboardList size={24} /></span>
        <div>
          <strong>Release requirements</strong>
          <p>Windows and Android delivery criteria for the Tauheed School demo.</p>
        </div>
      </div>
      <div className="requirements-filters" aria-label="Filter requirements">
        {["All", "Shared application", "Windows", "Android", "Release"].map(name => (
          <button key={name} type="button" aria-pressed={filter === name}
            className={filter === name ? "active" : ""} onClick={() => setFilter(name)}>
            {name}
          </button>
        ))}
      </div>
      <div className="requirements-grid">
        {sections.filter(s => filter === "All" || s.name === filter).map(s => (
          <article className="requirements-card" key={s.name}>
            <header>
              <span><s.icon size={21} /></span>
              <div><h2>{s.name}</h2><small>{s.label}</small></div>
            </header>
            <ul>{s.items.map(item => <li key={item}>{item}</li>)}</ul>
          </article>
        ))}
      </div>
    </section>
  );
}
