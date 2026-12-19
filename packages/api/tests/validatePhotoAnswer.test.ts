import { describe, expect, it, mock } from "bun:test";
import { validatePhotoAnswer } from "../src/actions/conversation/validatePhotoAnswer";

function createDb(file: unknown) {
  let updatedValues: Record<string, unknown> | undefined;
  const updateWhere = mock(async () => []);
  const updateSet = mock((values: Record<string, unknown>) => {
    updatedValues = values;
    return { where: updateWhere };
  });
  const update = mock(() => ({ set: updateSet }));

  return {
    db: {
      query: {
        fileUpload: {
          findFirst: mock(async () => file),
        },
      },
      update,
    } as any,
    update,
    updateSet,
    getUpdatedValues: () => updatedValues,
  };
}

const input = {
  conversationId: "conv_1",
  organizationId: "org_1",
  fieldId: "field_1",
  fileId: "file_1",
};

describe("validatePhotoAnswer", () => {
  it("accepts a photo owned by the conversation and clears its temporary expiry", async () => {
    const { db, updateSet, getUpdatedValues } = createDb({ id: "file_1" });

    const result = await validatePhotoAnswer(input, { db });

    expect(result).toEqual({ valid: true });
    expect(updateSet).toHaveBeenCalledWith({ expiresAt: null });
    expect(getUpdatedValues()).toEqual({ expiresAt: null });
  });

  it("rejects a photo that does not belong to the conversation, org, or is deleted/non-photo", async () => {
    const { db, update } = createDb(null);

    const result = await validatePhotoAnswer(input, { db });

    expect(result.valid).toBe(false);
    expect(result.error).toContain("choose the photo again");
    expect(update).not.toHaveBeenCalled();
  });
});
