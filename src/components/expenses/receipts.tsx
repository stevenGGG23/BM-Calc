"use client";

import { ChevronLeft, ChevronRight, Download, ExternalLink, FileText, Trash2 } from "lucide-react";
import { useState } from "react";
import { createPortal } from "react-dom";
import type { Bill, Receipt } from "@/lib/expenses";
import { receiptAddress } from "@/lib/receipt-files";
import { Dialog } from "../form";
import { useBook } from "./book";
import { PickFiles } from "./bill-form";

const isPhoto = ({ type }: Receipt) => type === "image/jpeg" || type === "image/png";

/** The bigger picture that shows next to the small one while the mouse is over it. It lies over the page, so no table can cut it off. */
export function Preview({ receipt, near }: { receipt: Receipt; near: DOMRect }) {
  const style = { left: near.right + 8, top: Math.max(8, Math.min(near.top - 120, window.innerHeight - 348)) };
  return createPortal(
    <span className="receipt-preview" style={style} aria-hidden>
      {isPhoto(receipt) ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private file behind a link that lasts a minute
        <img src={receiptAddress(receipt.id)} alt="" />
      ) : receipt.type === "application/pdf" ? (
        <iframe src={`${receiptAddress(receipt.id)}#toolbar=0&navpanes=0&view=Fit`} title="" tabIndex={-1} />
      ) : (
        <FileText size={40} />
      )}
    </span>,
    document.body,
  );
}

/** A small picture of a receipt. A file that has none, such as a PDF, gets a sign of its kind. */
export function Thumb({ receipt }: { receipt: Receipt }) {
  const [broken, setBroken] = useState(false);
  return (
    <span className="thumb">
      {isPhoto(receipt) && !broken ? (
        // eslint-disable-next-line @next/next/no-img-element -- a private file behind a link that lasts a minute
        <img src={receiptAddress(receipt.id)} alt="" loading="lazy" decoding="async" onError={() => setBroken(true)} />
      ) : (
        <FileText size={20} />
      )}
    </span>
  );
}

/** Small picture, bigger under the mouse, full size with a click. */
export function ReceiptButton({ receipt, label, more = 0, onClick }: { receipt: Receipt; label: string; more?: number; onClick: () => void }) {
  const [near, setNear] = useState<DOMRect | null>(null);
  return (
    <>
      <button
        type="button"
        className="receipt-button"
        aria-label={label}
        onClick={() => {
          setNear(null);
          onClick();
        }}
        onPointerEnter={(event) => event.pointerType === "mouse" && setNear(event.currentTarget.getBoundingClientRect())}
        onPointerLeave={() => setNear(null)}
      >
        <Thumb receipt={receipt} />
        {more > 0 && <span className="thumb-more">+{more}</span>}
      </button>
      {near && <Preview receipt={receipt} near={near} />}
    </>
  );
}

function Shown({ receipt }: { receipt: Receipt }) {
  const [broken, setBroken] = useState(false);
  if (isPhoto(receipt) && !broken) {
    return (
      // Opens in its own tab too, where a phone can zoom all the way in.
      <a href={receiptAddress(receipt.id)} target="_blank" rel="noreferrer" className="receipt-photo">
        {/* eslint-disable-next-line @next/next/no-img-element -- a private file behind a link that lasts a minute */}
        <img src={receiptAddress(receipt.id)} alt={receipt.name} onError={() => setBroken(true)} />
      </a>
    );
  }
  if (receipt.type === "application/pdf") {
    return (
      <>
        <iframe className="receipt-pdf only-mouse" src={receiptAddress(receipt.id)} title={receipt.name} />
        {/* Phones show only the first page inside another page, so there it opens by itself. */}
        <a className="button button-main only-touch" href={receiptAddress(receipt.id)} target="_blank" rel="noreferrer">
          <FileText aria-hidden size={18} />
          Open the PDF
        </a>
      </>
    );
  }
  return <p className="note">{broken ? "This receipt could not be opened. Check your connection." : "This browser cannot show this kind of photo. Download it to see it."}</p>;
}

/** All receipts of one bill, one at a time and full size. */
export function ReceiptViewer({ bill, title, first = 0, onClose }: { bill: Bill; title: string; first?: number; onClose: () => void }) {
  const { remove, addFiles, busy } = useBook();
  const [at, setAt] = useState(first);
  const { receipts } = bill;
  const i = Math.min(at, receipts.length - 1);
  const receipt = receipts[i];
  return (
    <Dialog title={title} onClose={onClose}>
      {receipt ? (
        <>
          <Shown key={receipt.id} receipt={receipt} />
          <p className="receipt-name">{receipt.name}</p>
          {receipts.length > 1 && (
            <div className="receipt-steps">
              <button type="button" className="icon-button" aria-label="Previous receipt" disabled={i === 0} onClick={() => setAt(i - 1)}>
                <ChevronLeft aria-hidden size={24} />
              </button>
              <span role="status">
                {i + 1} of {receipts.length}
              </span>
              <button type="button" className="icon-button" aria-label="Next receipt" disabled={i === receipts.length - 1} onClick={() => setAt(i + 1)}>
                <ChevronRight aria-hidden size={24} />
              </button>
            </div>
          )}
          <div className="button-row">
            <a className="button button-main" href={receiptAddress(receipt.id, true)}>
              <Download aria-hidden size={18} />
              Download
            </a>
            <a className="button" href={receiptAddress(receipt.id)} target="_blank" rel="noreferrer">
              <ExternalLink aria-hidden size={18} />
              Open in a new tab
            </a>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => {
                void remove({ kind: "receipt", id: receipt.id, words: "Receipt deleted." });
                // Undo is on the page behind this window.
                onClose();
              }}
            >
              <Trash2 aria-hidden size={18} />
              Delete
            </button>
          </div>
        </>
      ) : (
        <p>No receipt yet.</p>
      )}
      <PickFiles
        onPick={(files) => {
          addFiles(bill.id, files);
          onClose();
        }}
      />
    </Dialog>
  );
}
