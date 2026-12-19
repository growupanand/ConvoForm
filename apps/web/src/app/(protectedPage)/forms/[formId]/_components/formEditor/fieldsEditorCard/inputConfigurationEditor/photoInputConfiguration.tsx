import {
  PHOTO_LIMITS,
  type PhotoInputConfigSchema,
} from "@convoform/db/src/schema";
import {
  Badge,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@convoform/ui";
import type { UseFormReturn } from "react-hook-form";

import { OptionalText } from ".";
import type { FormHookData } from "../useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
};

export function PhotoInputConfiguration({ formHook }: Readonly<Props>) {
  const configuration = formHook.watch(
    "fieldConfiguration.inputConfiguration",
  ) as PhotoInputConfigSchema;
  const source = configuration?.source ?? "both";

  return (
    <>
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.source"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Photo source</FormLabel>
            <Select
              value={field.value ?? "both"}
              onValueChange={field.onChange}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Select photo source" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="both">Camera or upload</SelectItem>
                <SelectItem value="camera">Camera only</SelectItem>
                <SelectItem value="upload">Upload only</SelectItem>
              </SelectContent>
            </Select>
            <FormDescription>
              Choose whether respondents take a new photo, upload one, or can do
              either.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      {source !== "upload" && (
        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.camera"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Camera</FormLabel>
              <Select
                value={field.value ?? "choice"}
                onValueChange={field.onChange}
              >
                <FormControl>
                  <SelectTrigger>
                    <SelectValue placeholder="Select camera" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  <SelectItem value="user">Front camera</SelectItem>
                  <SelectItem value="environment">Back camera</SelectItem>
                  <SelectItem value="choice">Respondent chooses</SelectItem>
                </SelectContent>
              </Select>
              <FormDescription>
                Used when respondents take a photo with the in-browser camera.
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      )}

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.helpText"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Help Text <OptionalText />
            </FormLabel>
            <FormControl>
              <Input
                {...field}
                placeholder="e.g. Upload a clear photo of your ID"
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="space-y-2 rounded-xl border p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Photo</Badge>
          <span className="font-medium">
            One photo, resized to {PHOTO_LIMITS.MAX_EDGE_PX}px before upload
          </span>
        </div>
        <p className="text-muted-foreground">
          Respondents can choose JPEG, PNG, WebP or HEIC images up to 30 MB.
          Photos are compressed to JPEG and stripped of location metadata in the
          browser.
        </p>
        <p className="text-muted-foreground">
          Photos are kept until deleted and have their own 1 GB organization
          quota. Respondents on Telegram or WhatsApp are asked to continue on
          the web for this question.
        </p>
      </div>
    </>
  );
}
