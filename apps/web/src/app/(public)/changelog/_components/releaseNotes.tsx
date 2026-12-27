import type { ComponentType } from "react";

import {
  generateMDXComponentFileName,
  generateReleaseMDXFileName,
  releaseMDXComponents,
} from "@convoform/release";

import styles from "./changelogTimeline.module.css";
import { ReleaseImage } from "./releaseImage";
import { ReleaseVideo } from "./releaseVideo";

/** What release notes can use: markdown images and `<ReleaseVideo />`. */
const notesComponents = { img: ReleaseImage, ReleaseVideo };

const components = releaseMDXComponents as Record<
  string,
  ComponentType<{ components?: typeof notesComponents }> | undefined
>;

function releaseNotesKey(version: string) {
  const fileName = generateReleaseMDXFileName(version);
  return generateMDXComponentFileName(fileName);
}

export function hasReleaseNotes(version: string) {
  return Boolean(components[releaseNotesKey(version)]);
}

export function ReleaseNotes({ version }: { version: string }) {
  const Notes = components[releaseNotesKey(version)];
  if (!Notes) return null;

  return (
    <div className={styles.notesBody}>
      <Notes components={notesComponents} />
    </div>
  );
}
