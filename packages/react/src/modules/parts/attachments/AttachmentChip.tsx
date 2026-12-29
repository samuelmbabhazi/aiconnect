// A file of a question as a chip: a thumbnail for an image, an icon with the name and the size for a
// document or an image whose data is gone, a ring while the page reads it, and a note when the account that
// answers does not read it. In the question box the chip has a remove button; in the conversation an image's
// chip opens the lightbox.

import type { AttachmentKind } from '@tensorpass/aiconnect/attachments';
import { useModuleCopy } from '../../../ModuleCopyContext.ts';
import { useFocusHandoff } from '../../useFocusHandoff.ts';
import { CloseIcon, FileIcon } from '../icons.tsx';
import { fileSize } from './fileSize.ts';

export interface AttachmentChipProps {
  name: string;
  size: number;
  kind: AttachmentKind;
  // The image as the model receives it, for the thumbnail; absent while the page reads it, and empty in a
  // conversation taken back from an earlier page.
  preview?: string;
  reading?: boolean;
  // Why the account that answers will not read the file.
  note?: string;
  onRemove?: () => void;
  onOpen?: () => void;
}

type ChipFaceProps = Pick<AttachmentChipProps, 'name' | 'size' | 'preview'> & { kind?: AttachmentKind };

function ChipFace({ name, size, kind, preview }: ChipFaceProps) {
  const { locale } = useModuleCopy();
  if (kind === 'image') {
    return preview ? <img className="aic-chip-thumb" src={preview} alt="" /> : <span className="aic-chip-thumb" />;
  }
  return (
    <>
      <span className="aic-chip-icon"><FileIcon /></span>
      <span className="aic-chip-text">
        <span className="aic-chip-name" dir="auto">{name}</span>
        <span className="aic-chip-size">{fileSize(size, locale)}</span>
      </span>
    </>
  );
}

export function AttachmentChip({ reading, note, onRemove, onOpen, ...file }: AttachmentChipProps) {
  const { moduleMessages } = useModuleCopy();
  // An image with nothing to show, to read or to open is drawn as a document, not as an empty thumbnail.
  const gone = file.kind === 'image' && !file.preview && !reading && !onOpen;
  const face = gone ? { ...file, kind: undefined } : file;
  // Remove takes the chip away, and the field gets the focus.
  const handoff = useFocusHandoff<HTMLButtonElement>();
  const label = face.kind === 'image' ? `${moduleMessages.openImage}: ${face.name}` : face.name;
  return (
    <li className="aic-chip" data-kind={face.kind} data-reading={reading || undefined}
      data-unread={note ? true : undefined} title={note ?? face.name}>
      {onOpen ? (
        <button type="button" className="aic-chip-open" aria-label={label} onClick={onOpen}>
          <ChipFace {...face} />
        </button>
      ) : <ChipFace {...face} />}
      {reading ? <span className="aic-chip-ring" role="status" aria-label={moduleMessages.attachmentReading} /> : null}
      {note ? <span className="aic-visually-hidden">{note}</span> : null}
      {onRemove ? (
        <button ref={handoff} type="button" className="aic-chip-remove" onClick={onRemove}
          aria-label={moduleMessages.attachmentRemove.replaceAll('{name}', face.name)}>
          <CloseIcon />
        </button>
      ) : null}
    </li>
  );
}
