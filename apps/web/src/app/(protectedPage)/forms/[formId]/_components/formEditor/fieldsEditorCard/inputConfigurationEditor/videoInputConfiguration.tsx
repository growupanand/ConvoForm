import { formatFileSize } from "@convoform/common";
import {
  type VideoInputConfigSchema,
  estimateVideoSizeBytes,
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
  Switch,
} from "@convoform/ui";
import type { UseFormReturn } from "react-hook-form";

import { OptionalText } from ".";
import type { FormHookData } from "../useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
};

const DURATION_MIN_SECONDS = 15;
const DURATION_MAX_SECONDS = 180;

export function VideoInputConfiguration({ formHook }: Readonly<Props>) {
  const configuration = formHook.watch(
    "fieldConfiguration.inputConfiguration",
  ) as VideoInputConfigSchema;

  const maxDurationSeconds = Number(configuration?.maxDurationSeconds ?? 60);
  const quality = configuration?.quality ?? "standard";
  const estimatedSize = formatFileSize(
    estimateVideoSizeBytes(maxDurationSeconds, quality),
  );

  return (
    <>
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.maxDurationSeconds"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Maximum length (seconds)</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={DURATION_MIN_SECONDS}
                max={DURATION_MAX_SECONDS}
                step={1}
                value={field.value ?? 60}
                onChange={(event) => field.onChange(Number(event.target.value))}
              />
            </FormControl>
            <FormDescription>
              Between 15 and 180 seconds. Recording stops automatically at this
              length.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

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
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.quality"
        render={({ field }) => (
          <FormItem>
            <FormLabel>Quality</FormLabel>
            <Select
              value={field.value ?? "standard"}
              onValueChange={field.onChange}
            >
              <FormControl>
                <SelectTrigger>
                  <SelectValue placeholder="Select quality" />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                <SelectItem value="standard">Standard (480p)</SelectItem>
                <SelectItem value="hd">HD (720p)</SelectItem>
              </SelectContent>
            </Select>
            <FormDescription>
              At this length and quality, expect roughly {estimatedSize}.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.allowGalleryUpload"
        render={({ field }) => (
          <FormItem className="flex items-center justify-between gap-4 rounded-xl border p-3">
            <div className="space-y-1">
              <FormLabel>Allow gallery upload</FormLabel>
              <FormDescription>
                Respondents can pick an existing video instead of recording.
                Large 4K clips may be rejected by the size limit.
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                checked={field.value ?? false}
                onCheckedChange={field.onChange}
                aria-label="Allow gallery upload"
              />
            </FormControl>
          </FormItem>
        )}
      />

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
                placeholder="e.g. Tell us about your experience in 60 seconds"
              />
            </FormControl>
            <FormDescription>
              Shown to the respondent while they are recording their video.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="space-y-2 rounded-xl border p-3 text-sm">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">Video</Badge>
          <span className="font-medium">50 MB maximum per video</span>
        </div>
        <p className="text-muted-foreground">
          Recording stops automatically when the size limit is reached, even if
          time remains.
        </p>
        <p className="text-muted-foreground">
          Respondents on Telegram or WhatsApp are asked to continue on the web
          for this question. Put it last for the best experience.
        </p>
      </div>
    </>
  );
}
