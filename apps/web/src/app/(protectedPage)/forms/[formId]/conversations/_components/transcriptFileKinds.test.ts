import { describe, expect, it } from "bun:test";
import { buildTranscriptFileKinds } from "./transcriptFileKinds";

describe("buildTranscriptFileKinds", () => {
  it("maps video and file-upload answers to their chat display kind", () => {
    const kinds = buildTranscriptFileKinds([
      {
        fieldValue: "video_1",
        fieldConfiguration: { inputType: "video" },
      },
      {
        fieldValue: "photo_1",
        fieldConfiguration: { inputType: "photo" },
      },
      {
        fieldValue: "doc_1",
        fieldConfiguration: { inputType: "fileUpload" },
      },
      {
        fieldValue: "",
        fieldConfiguration: { inputType: "video" },
      },
      {
        fieldValue: "text_1",
        fieldConfiguration: { inputType: "text" },
      },
    ] as never);

    expect(kinds).toEqual({
      video_1: "video",
      photo_1: "photo",
      doc_1: "document",
    });
  });
});
