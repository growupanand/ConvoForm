import { describe, expect, it, mock } from "bun:test";
import { form } from "@convoform/db/src/schema";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { updateForm } from "../src/actions/form/updateForm";

// Mock rate limiter
mock.module("@convoform/rate-limiter", () => ({
  enforceRateLimit: {
    CORE_EDIT: mock(),
  },
}));

describe("updateForm Action", () => {
  const mockUserId = "user_123";
  const mockFormId = "form_123";

  const mockDb = {
    update: mock().mockReturnThis(),
    set: mock().mockReturnThis(),
    where: mock().mockReturnThis(),
    returning: mock(),
  } as any;

  const mockAnalytics = {
    track: mock(),
  } as any;

  const mockCtx = {
    db: mockDb,
    userId: mockUserId,
    orgId: "org_123",
    analytics: mockAnalytics,
  } as any;

  const validUpdateInput = {
    id: mockFormId,
    name: "Updated Name",
    overview: "Updated Overview",
    tone: { preset: "friendly" as const, customText: "" },
    welcomeScreenTitle: "Updated Title",
    welcomeScreenMessage: "Updated Message",
    welcomeScreenCTALabel: "Updated CTA",
    formFieldsOrders: ["field_1", "field_2"],
  };

  it("should update a form successfully", async () => {
    const mockUpdatedForm = {
      ...validUpdateInput,
      organizationId: "org_123",
      updatedAt: new Date(),
    };

    mockDb.returning.mockResolvedValueOnce([mockUpdatedForm]);

    const result = await updateForm(mockCtx, validUpdateInput);

    expect(enforceRateLimit.CORE_EDIT).toHaveBeenCalledWith(mockUserId);
    expect(mockDb.update).toHaveBeenCalledWith(form);
    expect(mockDb.set).toHaveBeenCalledWith(
      expect.objectContaining({
        tone: { preset: "friendly", customText: "" },
      }),
    );
    expect(mockAnalytics.track).toHaveBeenCalledWith(
      "form:update",
      expect.any(Object),
    );
    expect(result).toEqual(mockUpdatedForm);
  });

  it("should leave tone untouched when the input omits it", async () => {
    mockDb.returning.mockResolvedValueOnce([validUpdateInput]);
    const { tone: _tone, ...inputWithoutTone } = validUpdateInput;

    await updateForm(mockCtx, inputWithoutTone);

    expect(mockDb.set).toHaveBeenCalledWith(
      expect.not.objectContaining({ tone: expect.anything() }),
    );
  });

  it("should throw not found if no form was updated", async () => {
    mockDb.returning.mockResolvedValueOnce([]); // No form updated
    await expect(updateForm(mockCtx, validUpdateInput)).rejects.toThrow(
      "Form not found",
    );
  });

  it("should throw error if user is missing", async () => {
    const invalidCtx = { ...mockCtx, userId: undefined };
    await expect(updateForm(invalidCtx, validUpdateInput)).rejects.toThrow(
      "User not found",
    );
  });
});
