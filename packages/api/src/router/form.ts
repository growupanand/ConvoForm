import { and, eq, inArray } from "@convoform/db";
import {
  ANSWER_CHECK_PROVIDERS,
  form,
  formLabelSettingsSchema,
  formSpreadsheet,
  formVersion,
  languageCodeSchema,
  newFormSchema,
  patchFormSchema,
  user,
} from "@convoform/db/src/schema";
import { fileUpload } from "@convoform/db/src/schema/fileUploads/fileUpload";
import { hashFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/hash";
import { buildFormVersionSnapshot } from "@convoform/db/src/schema/formVersions/snapshot";
import { enforceRateLimit } from "@convoform/rate-limiter";
import { z } from "zod/v4";
import {
  type CreateFormInput,
  createForm,
  getOneFormWithFields,
  translateWithAI,
  updateForm,
  updateLanguageSettings,
  updateTranslations,
} from "../actions/form";
import {
  getFormPublishState,
  getPublishedFormWithFields,
} from "../actions/form/formVersionHelpers";
import { publishFormVersion } from "../actions/form/publishFormVersion";
import { updateFormInputSchema } from "../actions/form/updateForm";
import { formNotFoundError, formOrgWhere } from "../lib/formAccess";
import { PublicError } from "../lib/publicError";
import { orgPermissionProcedure } from "../procedures/orgPermissionProcedure";
import { orgProtectedProcedure } from "../procedures/orgProtectedProcedure";
import { publicProcedure } from "../procedures/publicProcedure";
import { createTRPCRouter } from "../trpc";

export const formRouter = createTRPCRouter({
  // Create form
  create: orgPermissionProcedure({ form: ["create"] })
    .input(newFormSchema)
    .mutation(async ({ input, ctx }) => {
      // The organization always comes from the session, never from the client.
      // Cast input to CreateFormInput due to type inference mismatch with formFields
      return await createForm(ctx, {
        ...input,
        organizationId: ctx.orgId,
      } as unknown as CreateFormInput);
    }),

  // Get all forms list for the caller's organization
  getAll: orgProtectedProcedure.query(async ({ ctx }) => {
    const forms = await ctx.db.query.form.findMany({
      where: (form, { eq }) => {
        return eq(form.organizationId, ctx.orgId);
      },
      orderBy: (form, { asc }) => asc(form.createdAt),
    });
    return forms;
  }),

  getOne: orgProtectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      return await ctx.db.query.form.findFirst({
        where: formOrgWhere(ctx, input.id),
      });
    }),

  /**
   * Minimal public status used by the respondent page to decide between the
   * form and the "not available" screen without exposing draft content.
   */
  getPublicStatus: publicProcedure
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      const formRow = await ctx.db.query.form.findFirst({
        where: eq(form.id, input.id),
        columns: { id: true, isPublished: true },
      });

      return formRow;
    }),

  /**
   * Published read used by respondents, channels and the landing demo. Never
   * returns draft field content.
   */
  getOneWithFields: publicProcedure
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      return await getPublishedFormWithFields(input.id, ctx);
    }),

  /**
   * Owner-only draft read used by the editor and its preview.
   */
  getDraftWithFields: orgProtectedProcedure
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      const ownedForm = await ctx.db.query.form.findFirst({
        where: formOrgWhere(ctx, input.id),
        columns: { id: true },
      });

      if (!ownedForm) {
        return undefined;
      }

      return await getOneFormWithFields(input.id, ctx);
    }),

  getPublishState: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      return await getFormPublishState(ctx, input.formId);
    }),

  getVersions: orgProtectedProcedure
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .query(async ({ input, ctx }) => {
      const ownedForm = await ctx.db.query.form.findFirst({
        where: formOrgWhere(ctx, input.formId),
        columns: { id: true },
      });

      if (!ownedForm) {
        throw formNotFoundError();
      }

      const versions = await ctx.db.query.formVersion.findMany({
        where: eq(formVersion.formId, input.formId),
        orderBy: (table, { desc }) => [desc(table.versionNumber)],
        columns: {
          id: true,
          versionNumber: true,
          publishedAt: true,
          publishedBy: true,
        },
      });

      const publisherIds = [
        ...new Set(versions.map((version) => version.publishedBy)),
      ];
      const publishers = publisherIds.length
        ? await ctx.db.query.user.findMany({
            where: inArray(user.id, publisherIds),
            columns: { id: true, name: true },
          })
        : [];
      const publisherNames = new Map(
        publishers.map((publisher) => [publisher.id, publisher.name]),
      );

      return versions.map((version) => ({
        id: version.id,
        versionNumber: version.versionNumber,
        publishedAt: version.publishedAt,
        publishedBy: {
          id: version.publishedBy,
          name: publisherNames.get(version.publishedBy) ?? "Unknown",
        },
      }));
    }),

  publish: orgPermissionProcedure({ form: ["publish"] })
    .input(
      z.object({
        formId: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);
      return await publishFormVersion(ctx, input.formId);
    }),

  // Patch partial form
  patch: orgPermissionProcedure({ form: ["update"] })
    // Opening and closing a form needs the publish permission.
    .input(patchFormSchema.omit({ isPublished: true }))
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);

      const { id, ...updatedData } = input;
      const [updatedForm] = await ctx.db
        .update(form)
        .set({
          ...updatedData,
        })
        .where(formOrgWhere(ctx, id))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      await ctx.analytics.track("form:update", {
        distinctId: ctx.userId,
        properties: input,
        groups: {
          organization: updatedForm.organizationId,
        },
      });

      return updatedForm;
    }),

  // Update the whole form
  updateForm: orgPermissionProcedure({ form: ["update"] })
    .input(updateFormInputSchema)
    .mutation(async ({ input, ctx }) => {
      return await updateForm(ctx, input);
    }),

  delete: orgPermissionProcedure({ form: ["delete"] })
    .input(
      z.object({
        id: z.string().min(1),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      // Execute database operations in a transaction
      const { deletedForm, filesToDelete, spreadsheetSource } =
        await ctx.db.transaction(async (tx) => {
          const spreadsheetSource = await tx.query.formSpreadsheet.findFirst({
            where: and(
              eq(formSpreadsheet.formId, input.id),
              eq(formSpreadsheet.organizationId, ctx.orgId),
            ),
            columns: { excelStoredPath: true },
          });

          // Delete the form first so a form from another organization can't
          // touch its files and we can return NOT_FOUND consistently.
          const [deletedForm] = await tx
            .delete(form)
            .where(formOrgWhere(ctx, input.id))
            .returning();

          if (!deletedForm) {
            throw formNotFoundError();
          }

          // Find all files associated with this form
          const filesToDelete = await tx.query.fileUpload.findMany({
            where: and(
              eq(fileUpload.formId, deletedForm.id),
              eq(fileUpload.isDeleted, false),
            ),
            columns: {
              id: true,
              storedPath: true,
              thumbnailPath: true,
              originalName: true,
            },
          });

          // Mark files as deleted in database
          for (const file of filesToDelete) {
            await tx
              .update(fileUpload)
              .set({
                isDeleted: true,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(fileUpload.id, file.id),
                  eq(fileUpload.formId, deletedForm.id),
                ),
              );
          }

          return { deletedForm, filesToDelete, spreadsheetSource };
        });

      // Delete files from storage (after successful DB transaction)
      // We do this outside the transaction because it's an external side effect
      const fileCleanupErrors: string[] = [];
      if (filesToDelete.length > 0 || spreadsheetSource?.excelStoredPath) {
        // Dynamic import to avoid loading this if not needed
        const { FileStorageService } = await import("@convoform/file-storage");
        const fileStorageService = new FileStorageService();

        for (const file of filesToDelete) {
          try {
            await fileStorageService.deleteFile(file.storedPath);
            console.log(
              `Successfully deleted file: ${file.originalName} (${file.id}) for form ${input.id}`,
            );
          } catch (storageError) {
            const errorMsg = `Failed to delete file from storage: ${file.originalName} (${file.id}) - ${storageError instanceof Error ? storageError.message : "Unknown error"}`;
            console.error(errorMsg);
            fileCleanupErrors.push(errorMsg);
          }

          if (file.thumbnailPath) {
            try {
              await fileStorageService.deleteFile(file.thumbnailPath);
            } catch (storageError) {
              const errorMsg = `Failed to delete thumbnail for: ${file.originalName} (${file.id}) - ${storageError instanceof Error ? storageError.message : "Unknown error"}`;
              console.error(errorMsg);
              fileCleanupErrors.push(errorMsg);
            }
          }
        }

        if (spreadsheetSource?.excelStoredPath) {
          try {
            await fileStorageService.deleteFile(
              spreadsheetSource.excelStoredPath,
            );
          } catch (storageError) {
            const errorMsg = `Failed to delete spreadsheet source for form ${input.id} - ${storageError instanceof Error ? storageError.message : "Unknown error"}`;
            console.error(errorMsg);
            fileCleanupErrors.push(errorMsg);
          }
        }
      }

      if (fileCleanupErrors.length > 0) {
        console.warn(
          `Form deletion completed with ${fileCleanupErrors.length} file cleanup errors for form ${input.id}`,
        );
      }

      await ctx.analytics.track("form:delete", {
        distinctId: ctx.userId,
        properties: {
          ...deletedForm,
          filesDeleted: filesToDelete.length,
          fileCleanupErrors: fileCleanupErrors.length,
        },
      });

      console.log(
        `Successfully deleted form ${input.id} with ${filesToDelete.length} associated files`,
      );

      return deletedForm;
    }),

  updateShowOrganizationName: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        showOrganizationName: z.boolean(),
        organizationName: z.string().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { showOrganizationName, organizationName } = input;

      if (
        showOrganizationName &&
        (!organizationName || organizationName.trim() === "")
      ) {
        throw new PublicError("Organization name is required");
      }

      const [updatedForm] = await ctx.db
        .update(form)
        .set({ showOrganizationName, organizationName })
        .where(formOrgWhere(ctx, input.formId))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      return updatedForm;
    }),

  updateShowOrganizationLogo: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        showOrganizationLogo: z.boolean(),
        organizationLogoUrl: z.string().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { showOrganizationLogo, organizationLogoUrl } = input;

      if (
        showOrganizationLogo &&
        (!organizationLogoUrl || organizationLogoUrl.trim() === "")
      ) {
        throw new PublicError("Organization logo url is required");
      }

      const [updatedForm] = await ctx.db
        .update(form)
        .set({ showOrganizationLogo, organizationLogoUrl })
        .where(formOrgWhere(ctx, input.formId))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      return updatedForm;
    }),

  updateShowCustomEndScreenMessage: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        showCustomEndScreenMessage: z.boolean(),
        customEndScreenMessage: z.string().optional(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { showCustomEndScreenMessage } = input;
      const customEndScreenMessage =
        typeof input.customEndScreenMessage === "string"
          ? input.customEndScreenMessage.trim()
          : "";

      const [updatedForm] = await ctx.db
        .update(form)
        .set({ showCustomEndScreenMessage, customEndScreenMessage })
        .where(formOrgWhere(ctx, input.formId))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      return updatedForm;
    }),

  updateAnswerCheckProvider: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        answerCheckProvider: z.enum(ANSWER_CHECK_PROVIDERS),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const [updatedForm] = await ctx.db
        .update(form)
        .set({ answerCheckProvider: input.answerCheckProvider })
        .where(formOrgWhere(ctx, input.formId))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      await ctx.analytics.track("form:update_answer_check", {
        distinctId: ctx.userId,
        properties: {
          formId: input.formId,
          answerCheckProvider: input.answerCheckProvider,
        },
        groups: {
          organization: updatedForm.organizationId,
        },
      });

      return updatedForm;
    }),

  updateLabelSettings: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        labelSettings: formLabelSettingsSchema,
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const [updatedForm] = await ctx.db
        .update(form)
        .set({ labelSettings: input.labelSettings })
        .where(formOrgWhere(ctx, input.formId))
        .returning();

      if (!updatedForm) {
        throw formNotFoundError();
      }

      await ctx.analytics.track("form:update_label_settings", {
        distinctId: ctx.userId,
        properties: {
          formId: input.formId,
          categoriesEnabled: input.labelSettings.categoriesEnabled,
          categoryCount: input.labelSettings.categories.length,
        },
        groups: {
          organization: updatedForm.organizationId,
        },
      });

      return updatedForm;
    }),

  updateLanguageSettings: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        defaultLanguage: languageCodeSchema,
        enabledLanguages: z.array(languageCodeSchema).max(10),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);
      return await updateLanguageSettings(ctx, input);
    }),

  updateTranslations: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        language: languageCodeSchema,
        patch: z.record(
          z.string().min(1).max(500),
          z.string().max(2000).nullable().optional(),
        ),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);
      return await updateTranslations(ctx, input);
    }),

  translateWithAI: orgPermissionProcedure({ form: ["update"] })
    .input(
      z.object({
        formId: z.string().min(1),
        language: languageCodeSchema,
        mode: z.enum(["missingAndOutdated", "all"]),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      await enforceRateLimit.CORE_EDIT(ctx.userId);
      await enforceRateLimit.AI_PROTECTED_SESSION(ctx.userId);
      return await translateWithAI(ctx, input);
    }),

  updateIsPublished: orgPermissionProcedure({ form: ["publish"] })
    .input(
      z.object({
        formId: z.string().min(1),
        isPublished: z.boolean(),
      }),
    )
    .mutation(async ({ input, ctx }) => {
      const { isPublished } = input;

      return await ctx.db.transaction(async (tx) => {
        let firstPublishedAt: Date | undefined;

        // Opening a form that has never been versioned publishes v1 first, so
        // respondents always have a stable snapshot to start from.
        if (isPublished) {
          const latestVersion = await tx.query.formVersion.findFirst({
            where: eq(formVersion.formId, input.formId),
            orderBy: (table, { desc }) => [desc(table.versionNumber)],
            columns: { id: true },
          });

          if (!latestVersion) {
            const formWithFields = await tx.query.form.findFirst({
              where: formOrgWhere(ctx, input.formId),
              with: {
                formFields: true,
                formDesigns: {
                  orderBy: (design, { asc }) => [asc(design.createdAt)],
                },
              },
            });

            if (!formWithFields) {
              throw formNotFoundError();
            }

            const { formFields, formDesigns, ...formRow } = formWithFields;
            const snapshot = buildFormVersionSnapshot(
              formRow,
              formFields,
              formDesigns ?? [],
            );
            firstPublishedAt = new Date();

            await tx
              .insert(formVersion)
              .values({
                formId: input.formId,
                versionNumber: 1,
                publishedAt: firstPublishedAt,
                publishedBy: ctx.userId,
                snapshot,
                snapshotHash: hashFormVersionSnapshot(snapshot),
              })
              .onConflictDoNothing();
          }
        }

        const [updatedForm] = await tx
          .update(form)
          .set({
            isPublished,
            ...(firstPublishedAt ? { publishedAt: firstPublishedAt } : {}),
          })
          .where(formOrgWhere(ctx, input.formId))
          .returning();

        if (!updatedForm) {
          throw formNotFoundError();
        }

        return updatedForm;
      });
    }),
});
