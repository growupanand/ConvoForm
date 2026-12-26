"use client";

import { useErrorShake } from "@/hooks/use-error-shake";
import { getBrowserUploadErrorType } from "@/lib/analytics/browserUploadError";
import { cn } from "@/lib/utils";
import { api } from "@/trpc/react";
import { formatFileSize } from "@convoform/common";
import type { FileUploadInputConfigSchema } from "@convoform/db/src/schema";
import { Badge, Button } from "@convoform/ui";
import { Form, FormControl, FormField, FormItem } from "@convoform/ui";
import { toast } from "@convoform/ui";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, Upload, X } from "lucide-react";
import { useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod/v4";
import { useFormContext } from "../formContext";
import {
  getAccentFocusClass,
  getButtonChromeClasses,
  getCornerRadiusClass,
  getPrimaryButtonClasses,
} from "../formDesignStyles";
import type { InputProps } from "./";
import { DesignPreviewContinueButton } from "./designPreviewContinue";
import { DynamicFormErrorMessage } from "./formErrorMessage";

type Props = InputProps & {
  inputConfiguration: FileUploadInputConfigSchema;
};

function createFormSchema(t: ReturnType<typeof useFormContext>["t"]) {
  return z.object({
    file: z
      .instanceof(File)
      .refine((file) => file.size <= 5 * 1024 * 1024, t("ask.upload.fileSize"))
      .refine(
        (file) =>
          ["image/jpeg", "image/jpg", "application/pdf"].includes(file.type),
        t("ask.upload.fileTypes"),
      )
      .optional(),
  });
}

export type FormData = z.infer<ReturnType<typeof createFormSchema>>;

export function FileUploadInput({
  inputConfiguration,
  submitAnswer,
  currentField,
}: Readonly<Props>) {
  const { t, resolveField, currentFormDesign, previewMode, trackViewerEvent } =
    useFormContext();
  const theme = currentFormDesign.theme;
  const isInertPreview = previewMode === "design" || previewMode === "ai";
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const formSchema = useMemo(() => createFormSchema(t), [t]);
  const resolvedField = currentField ? resolveField(currentField) : undefined;
  const helpText = resolvedField?.helpText ?? inputConfiguration?.helpText;

  const formHook = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      file: undefined,
    },
  });

  const errorMessage = formHook.formState.errors.file?.message;
  const shakeRef = useErrorShake<HTMLDivElement>(
    errorMessage,
    formHook.formState.submitCount,
  );

  const { convoFormHook } = useFormContext();
  const { conversation } = convoFormHook;
  const conversationId = conversation?.id;

  const uploadFileMutation = api.fileUpload.uploadFile.useMutation({
    onSuccess: async (result: { fileId: string }) => {
      toast.success(t("ask.upload.success"));
      // Submit the file ID as the answer to continue the conversation
      await submitAnswer(result.fileId);
      setSelectedFile(null);
      formHook.reset();
    },
    onError: (error, upload) => {
      toast.error(t("ask.upload.failed", { message: error.message }));
      const errorType = getBrowserUploadErrorType(error);
      if (errorType) {
        trackViewerEvent("fileUpload:failed", {
          uploadType: "file",
          stage: "browser_upload",
          errorType,
          fieldId: currentField?.id,
          fieldType: "fileUpload",
          mimeType: upload.fileType,
          fileSize: upload.fileSize,
        });
      }
    },
  });

  const handleFormSubmit = async (formData: FormData) => {
    if (isInertPreview) {
      return;
    }

    if (!formData.file) {
      toast.error(t("ask.upload.selectFile"));
      return;
    }

    if (!conversationId) {
      toast.error(t("ask.upload.noConversation"));
      return;
    }

    // Convert File to buffer for API call
    const fileBuffer = await formData.file.arrayBuffer();
    const fileBufferString = Buffer.from(fileBuffer).toString("base64");

    uploadFileMutation.mutate({
      fileName: formData.file.name,
      fileSize: formData.file.size,
      fileType: formData.file.type as
        | "image/jpeg"
        | "image/jpg"
        | "application/pdf",
      fileBuffer: fileBufferString,
      conversationId: conversationId, // Required for public uploads
    });
  };

  const handleFileSelect = (file: File | undefined) => {
    if (isInertPreview) {
      return;
    }

    setSelectedFile(file || null);
    formHook.setValue("file", file);
    if (file) {
      formHook.clearErrors("file");
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);

    if (isInertPreview) {
      return;
    }

    const files = e.dataTransfer.files;
    if (files?.[0]) {
      handleFileSelect(files[0]);
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (isInertPreview) {
      return;
    }
    setDragActive(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
  };

  const removeFile = () => {
    setSelectedFile(null);
    formHook.setValue("file", undefined);
    formHook.clearErrors("file");
  };

  return (
    <Form {...formHook}>
      <form onSubmit={formHook.handleSubmit(handleFormSubmit)}>
        <div className="space-y-4">
          {helpText && (
            <p className="text-sm text-muted-foreground mt-2">{helpText}</p>
          )}

          <FormField
            control={formHook.control}
            name="file"
            render={() => (
              <FormItem
                className={cn("t-input-wrap", errorMessage && "is-error")}
              >
                <FormControl>
                  <div
                    ref={shakeRef}
                    className={cn(
                      "t-input space-y-4",
                      errorMessage && "is-error",
                    )}
                  >
                    {!selectedFile ? (
                      <div
                        className={cn(
                          "border-2 border-dashed rounded-lg p-8 text-center transition-colors",
                          isInertPreview ? "cursor-default" : "cursor-pointer",
                          dragActive
                            ? "border-blue-500 bg-blue-50"
                            : "border-gray-300 hover:border-gray-400",
                          getCornerRadiusClass(theme),
                          getAccentFocusClass(theme),
                          getAccentFocusClass(theme) &&
                            "focus-visible:outline-hidden focus-visible:ring-2",
                        )}
                        onDrop={handleDrop}
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onClick={() => {
                          if (isInertPreview) {
                            return;
                          }
                          document.getElementById("file-input")?.click();
                        }}
                        onKeyDown={(e) => {
                          if (isInertPreview) {
                            return;
                          }
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            document.getElementById("file-input")?.click();
                          }
                        }}
                        role="button"
                        aria-disabled={isInertPreview}
                        tabIndex={isInertPreview ? -1 : 0}
                      >
                        <Upload className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-lg font-medium text-gray-900 mb-2">
                          {t("ask.upload.dropHere")}
                        </p>
                        <p className="text-sm text-gray-500 mb-4">
                          {t("ask.upload.support")}
                        </p>
                        <div className="flex justify-center gap-2">
                          <Badge variant="secondary">JPG</Badge>
                          <Badge variant="secondary">JPEG</Badge>
                          <Badge variant="secondary">PDF</Badge>
                        </div>
                      </div>
                    ) : (
                      <div
                        className={cn(
                          "border rounded-lg p-4 bg-gray-50",
                          getCornerRadiusClass(theme),
                        )}
                      >
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <FileText className="h-8 w-8 text-gray-600" />
                            <div>
                              <p className="font-medium text-gray-900">
                                {selectedFile.name}
                              </p>
                              <p className="text-sm text-gray-500">
                                {formatFileSize(selectedFile.size)}
                              </p>
                            </div>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={removeFile}
                            className={cn(
                              "text-red-500 hover:text-red-700",
                              ...getButtonChromeClasses(theme),
                            )}
                            aria-label={t("ask.upload.remove")}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    )}

                    <input
                      id="file-input"
                      type="file"
                      accept=".jpg,.jpeg,.pdf"
                      className="hidden"
                      disabled={isInertPreview}
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        handleFileSelect(file);
                      }}
                    />
                  </div>
                </FormControl>
                <DynamicFormErrorMessage />
              </FormItem>
            )}
          />

          <div className="text-xs text-gray-500 space-y-1">
            <p>• {t("ask.upload.maxSize")}</p>
            <p>• {t("ask.upload.deleted")}</p>
            <p>• {t("ask.upload.oneFile")}</p>
          </div>

          <Button
            type="submit"
            size="lg"
            className={cn(
              "w-full rounded-lg text-xl h-auto py-2 font-medium",
              ...getPrimaryButtonClasses(theme),
            )}
            disabled={
              isInertPreview || !selectedFile || uploadFileMutation.isPending
            }
          >
            {uploadFileMutation.isPending
              ? t("ask.upload.uploading")
              : t("ask.upload.uploadFile")}
          </Button>

          {isInertPreview && (
            <DesignPreviewContinueButton
              submitAnswer={submitAnswer}
              className="w-full rounded-lg text-xl h-auto py-2 font-medium"
            />
          )}
        </div>
      </form>
    </Form>
  );
}
