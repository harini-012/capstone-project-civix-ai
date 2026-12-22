import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardList, Droplets, Lightbulb, Route, Trash2, Users } from 'lucide-react';
import { api } from '../api';

const services = [
  { icon: Route, title: 'Roads', text: 'Potholes, broken footpaths and damaged road signs.' },
  { icon: Droplets, title: 'Water and drainage', text: 'Leaks, waterlogging and blocked drains.' },
  { icon: Trash2, title: 'Sanitation', text: 'Uncollected garbage and unclean public places.' },
  { icon: Lightbulb, title: 'Street lighting', text: 'Lamps that are dark, damaged or on all day.' },
];

const steps = [
  ['Submit a report', 'Describe the issue, add a location and attach a photo if you have one.'],
  ['Track progress', 'Use your complaint reference to see updates and departmental actions.'],
  ['Review the outcome', 'If a resolved issue persists, ask for it to be reviewed.'],
];

export default function Home({ user }) {
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api('/stats').then(setStats).catch(() => {});
  }, []);

  useEffect(() => {
    document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
  }, []);

  const figures = [
    [Users, 'Registered citizens', stats?.citizens],
    [ClipboardList, 'Reports filed', stats?.reports],
    [CheckCircle2, 'Reports resolved', stats?.resolved],
  ];

  return (
    <main className="home">
      <section className="hero" aria-labelledby="portal-title">
        <div className="wrap">
          <span className="eyebrow">Citizen grievance portal</span>
          <h1 id="portal-title">Citizen grievance services</h1>
          <p>Report a problem in your neighbourhood, get a reference number and follow what happens next.</p>
          <div className="hero-actions">
            <Link className="pill" to={user ? '/citizen/report' : '/register'}>Report an issue</Link>
            <Link className="pill ghost" to={user ? '/citizen/complaints' : '/login'}>Track my complaints</Link>
          </div>
          <a className="hero-browse" href="#services">Browse report categories →</a>
        </div>
      </section>

      <section className="stats" aria-label="Portal activity">
        <div className="wrap">
          {figures.map(([Icon, label, value]) => (
            <div key={label}>
              <Icon size={30} aria-hidden="true" />
              <div>
                <strong>{value ?? '–'}</strong>
                <span>{label}</span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="band" id="services">
        <div className="wrap">
          <h2>What you can report</h2>
          <div className="service-grid">
            {services.map(({ icon: Icon, title, text }) => (
              <article key={title}>
                <Icon size={32} aria-hidden="true" />
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="band tinted" id="how">
        <div className="wrap">
          <h2>How it works</h2>
          <ol className="step-list">
            {steps.map(([title, text]) => (
              <li key={title}>
                <h3>{title}</h3>
                <p>{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="cta-band" aria-label="Report an issue">
        <div className="wrap">
          <div className="cta-inner">
            <div>
              <h2>Seen a problem near you?</h2>
              <p>Tell the department once, keep your reference number and follow every step until it is fixed.</p>
            </div>
            <Link className="pill" to={user ? '/citizen/report' : '/register'}>Report an issue</Link>
          </div>
        </div>
      </section>
    </main>
  );
}