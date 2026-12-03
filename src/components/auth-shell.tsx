import type { ReactNode } from "react";

import { Logo } from "@/components/logo";

interface AuthShellProps {
  mode: "login" | "register";
  children: ReactNode;
}

const COPY = {
  login: {
    eyebrow: "Welcome back",
    title: "Make every ad dollar count.",
  },
  register: {
    eyebrow: "Your next growth chapter",
    title: "Better decisions start here.",
  },
};

export function AuthShell({ mode, children }: AuthShellProps) {
  const copy = COPY[mode];

  return (
    <main className="auth-page">
      <div className="auth-layout">
        <section className="auth-showcase">
          <div className="auth-brand">
            <Logo href="/" className="text-white" />
          </div>

          <div className="auth-copy">
            <p className="auth-eyebrow">{copy.eyebrow}</p>
            <h1>{copy.title}</h1>
          </div>

          <div className="auth-scene" aria-hidden="true">
            <div className="auth-orbit auth-orbit-one" />
            <div className="auth-orbit auth-orbit-two" />
            <div className="auth-dashboard-card">
              <div className="auth-dashboard-heading">
                <div>
                  <span className="auth-dashboard-caption">WORKSPACE OVERVIEW</span>
                  <strong>Performance snapshot</strong>
                </div>
                <span className="auth-dashboard-period">Last 30 days</span>
              </div>
              <div className="auth-dashboard-metrics">
                <div>
                  <span>Ad spend</span>
                  <strong>$12,480</strong>
                  <small>↘ 8.2% this month</small>
                </div>
                <div>
                  <span>Conversions</span>
                  <strong>1,284</strong>
                  <small>↗ 18.6% this month</small>
                </div>
                <div className="auth-dashboard-roas">
                  <span>ROAS</span>
                  <strong>4.8×</strong>
                  <small>Healthy return</small>
                </div>
              </div>
              <div className="auth-chart">
                {[34, 48, 39, 62, 53, 76, 64, 88, 70, 96, 78, 100].map((height, index) => (
                  <i key={index} style={{ height: `${height}%` }} />
                ))}
              </div>
              <div className="auth-chart-labels">
                <span>Week 1</span>
                <span>Week 2</span>
                <span>Week 3</span>
                <span>Week 4</span>
              </div>
            </div>
            <div className="auth-float-card auth-float-growth">
              <span className="auth-float-icon">↗</span>
              <span>
                <small>Lead growth</small>
                <strong>+24.8%</strong>
              </span>
            </div>
            <div className="auth-float-card auth-float-status">
              <span className="auth-status-dot" />
              <span>
                <small>Campaign health</small>
                <strong>Looking good</strong>
              </span>
            </div>
          </div>
        </section>

        <section className="auth-form-area">
          <div className="auth-form-inner auth-form-flip">{children}</div>
          <p className="auth-footnote">Insightful advertising. Confident decisions.</p>
        </section>
      </div>
    </main>
  );
}
