import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import PublicLayout from '../components/layout/PublicLayout';
import { PageHeader } from '../components/ui';

const FAQS = [
  ['What is Helpmate?', 'Helpmate is an emergency coordination platform. You raise a request with a category and severity, your trusted contacts can be alerted, and responders registered on the platform can acknowledge, take, and resolve it while you track progress live.'],
  ['Does Helpmate call the police, fire brigade or an ambulance?', 'No. Helpmate does not automatically contact public emergency services. If life is at risk, call 112 (or your local emergency number) first. The Call 112 button is always available in the app.'],
  ['What happens when I send an emergency request?', 'Your request enters a priority queue seen by responders and admins. If you chose to notify contacts, each contact with an email address receives an alert. You can see on the request page whether each email was delivered and whether the contact replied.'],
  ['Who can see my location?', 'Only if you choose to share it. It is attached to that one request and visible to you, admins, and responders handling it. If you decline, no coordinates are stored. Deleting your account removes your requests and location data.'],
  ['Why do some contacts show “skipped”?', 'Alerts are sent by email, so a contact needs an email address. Add one in the Contacts page. Phone numbers are shown to help you call people directly.'],
  ['How do I become a responder?', 'An admin assigns the responder role to your account. Ask your organisation’s Helpmate administrator.'],
  ['Does Nearby Help work offline?', 'No. It needs your device location and an internet connection to search OpenStreetMap data. The helplines page and first-aid guides are plain reference content that load with the app.'],
  ['Is the first-aid content medical advice?', 'No. It is general guidance and does not replace first-aid training or professional care. Always call emergency services for serious situations.'],
  ['Can I delete my data?', 'Yes. Profile → Account lets you permanently delete your account along with your contacts, requests, messages and notifications.'],
];

export default function Faq({ publicPage }) {
  const [open, setOpen] = useState(0);
  const body = (
    <div style={publicPage ? { maxWidth: 760, margin: '0 auto', padding: '2.5rem 1.25rem 4rem' } : undefined}>
      <PageHeader title="Help & FAQ" subtitle="Straight answers about how Helpmate works." />
      {FAQS.map(([q, a], i) => (
        <div className="accordion" key={q}>
          <button aria-expanded={open === i} aria-controls={`faq-${i}`} onClick={() => setOpen(open === i ? -1 : i)}>
            <span style={{ flex: 1 }}>{q}</span><ChevronDown size={18} style={{ transform: open === i ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
          </button>
          {open === i && <div className="panel" id={`faq-${i}`}><p style={{ margin: 0 }}>{a}</p></div>}
        </div>
      ))}
    </div>
  );
  return publicPage ? <PublicLayout>{body}</PublicLayout> : body;
}
