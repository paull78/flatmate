import { useState, type ReactNode } from "react";
import { DemoLine } from "./DemoLine";

// The demo build's page (spec demo): the demo line over the app, and on a device with no mouse or trackpad the phone
// note over both. The app mounts behind the note, so "Open anyway" is instant; the note comes back on the next load.
export function DemoFrame({ app, phoneNote }: { app: ReactNode; phoneNote: boolean }) {
  const [noteOpen, setNoteOpen] = useState(phoneNote);
  return (
    <div className="demo-frame">
      <DemoLine />
      <div className="demo-app">{app}</div>
      {noteOpen ? (
        <div className="phone-note" data-testid="phone-note">
          <div className="phone-note-card">
            <p>Flatmate is made for a computer with a mouse or trackpad.</p>
            <div className="phone-note-actions">
              <button type="button" onClick={() => setNoteOpen(false)}>Open anyway</button>
              <a href="/#houses">Back to the houses</a>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
