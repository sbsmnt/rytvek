import { ArrowUpRight, Info } from "lucide-react";
import {
  MorphingDialog,
  MorphingDialogBody,
  MorphingDialogClose,
  MorphingDialogContent,
  MorphingDialogSubtitle,
  MorphingDialogTitle,
  MorphingDialogTrigger,
} from "@/components/ui/morphing-dialog";

const links = [
  ["Rytvek source", "https://github.com/sbsmnt/rytvek"],
  ["LXR-02 firmware source", "https://github.com/erica-synths/lxr-desktop-app"],
  ["GPL-3.0 license", "https://www.gnu.org/licenses/gpl-3.0.html"],
];

// Origin, copyright, warranty and license notices. Keep in step with NOTICE.md and the README.
export function About() {
  return (
    <MorphingDialog>
      <MorphingDialogTrigger
        className="aboutLink"
        style={{ borderRadius: 8 }}
        aria-label="Based on the LXR-02 firmware. Origin and license"
      >
        <Info aria-hidden="true" />
        <MorphingDialogTitle className="aboutLabel">
          Based on the LXR-02 firmware
        </MorphingDialogTitle>
      </MorphingDialogTrigger>
      <MorphingDialogContent className="about" style={{ borderRadius: 14 }}>
        <div className="aboutHead">
          <MorphingDialogTitle className="text-lg">
            Based on the LXR-02 firmware
          </MorphingDialogTitle>
          <MorphingDialogSubtitle>
            Rytvek is an unofficial, independent project. It is not affiliated
            with or approved by Erica Synths.
          </MorphingDialogSubtitle>
        </div>
        <MorphingDialogBody className="aboutBody">
          <h3>What comes from the LXR-02</h3>
          <p>
            The drum voices are a modified, partial port of the open source
            firmware for the Erica Synths LXR-02 drum machine. The port adapts
            its oscillator, envelope, distortion and filter code. It was
            modified for the browser on 18 December 2026 and does not sound
            identical to the hardware.
          </p>
          <h3>Copyright and license</h3>
          <p>
            Original firmware copyright © 2012–2026 Erica Synths. Rytvek is free
            software under the GNU General Public License, version 3 only. You
            may redistribute and modify it under those terms. It comes with
            absolutely no warranty.
          </p>
          <h3>Trademarks</h3>
          <p>
            The names “Erica Synths”, “LXR” and “LXR-02” are used here only to
            identify the original work. The license grants no rights to them or
            to the associated logos.
          </p>
          <nav aria-label="Source and license">
            {links.map(([label, href]) => (
              <a key={href} href={href} target="_blank" rel="noreferrer">
                {label}
                <ArrowUpRight aria-hidden="true" />
              </a>
            ))}
          </nav>
        </MorphingDialogBody>
        <MorphingDialogClose />
      </MorphingDialogContent>
    </MorphingDialog>
  );
}
