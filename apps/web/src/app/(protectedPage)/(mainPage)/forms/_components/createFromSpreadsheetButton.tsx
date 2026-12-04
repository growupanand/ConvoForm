"use client";

import { Button } from "@convoform/ui";
import { FileSpreadsheet } from "lucide-react";
import { useState } from "react";

import { SpreadsheetFormModal } from "./spreadsheetFormModal";

export default function CreateFromSpreadsheetButton() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        variant="outline"
        className="cursor-pointer font-semibold"
        onClick={() => setOpen(true)}
      >
        <FileSpreadsheet className="mr-2 size-4 text-green-600" />
        <span className="text-green-700">From spreadsheet</span>
      </Button>
      <SpreadsheetFormModal open={open} setOpen={setOpen} />
    </>
  );
}
