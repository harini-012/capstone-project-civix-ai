import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ClipboardList, FilePlus2, ShieldCheck } from 'lucide-react';

const steps = [
  {
    icon: FilePlus2,
    title: 'Submit a report',
    text: 'Describe the issue, add a location, and attach a photo when available.',
  },
  {
    icon: ClipboardList,
    title: 'Track progress',
    text: 'Use your complaint reference to see updates and departmental actions.',
  },
  {
    icon: ShieldCheck,
    title: 'Review the outcome',
    text: 'See which actions have been verified and request a review if the issue persists.',
  },
];

export default function Home({ user }) {
  return (
    <main className="civic-home">
      <section className="civic-hero" aria-labelledby="homepage-title">
        <div className="civic-hero-inner">
          <div className="civic-hero-copy">
            <p className="civic-demo">Civic services demonstration</p>
            <h1 id="homepage-title">
              Report a local issue.<br />
              Follow it through.
            </h1>
            <p className="civic-intro">
              Tell us what needs attention in your neighbourhood and see how
              civic teams respond.
            </p>
            <div className="civic-actions">
              <Link
                className="btn primary"
                to={user ? '/citizen/report' : '/register'}
              >
                Report an issue <ArrowRight size={18} aria-hidden="true" />
              </Link>
              <Link
                className="btn civic-secondary"
                to={user ? '/citizen/complaints' : '/login'}
              >
                Track my complaints
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="civic-services" aria-labelledby="services-title">
        <h2 id="services-title">How CIVIX AI works</h2>
        <div className="civic-steps">
          {steps.map(({ icon: Icon, title, text }) => (
            <article key={title}>
              <Icon size={24} aria-hidden="true" />
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}