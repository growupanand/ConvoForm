import type { NumberInputConfigSchema } from "@convoform/db/src/schema";
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Switch,
} from "@convoform/ui";
import type { UseFormReturn } from "react-hook-form";

import { OptionalText } from ".";
import type { FormHookData } from "../useFieldSheet";

type Props = {
  formHook: UseFormReturn<FormHookData>;
};

function toOptionalNumber(raw: string) {
  if (raw.trim() === "") return undefined;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function NumberInputConfiguration({ formHook }: Readonly<Props>) {
  const configuration = formHook.watch(
    "fieldConfiguration.inputConfiguration",
  ) as NumberInputConfigSchema;

  const hasValidRange =
    typeof configuration?.min === "number" &&
    Number.isFinite(configuration.min) &&
    typeof configuration?.max === "number" &&
    Number.isFinite(configuration.max) &&
    configuration.min < configuration.max;

  return (
    <>
      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.placeholder"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Placeholder <OptionalText />
            </FormLabel>
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ""}
                placeholder="e.g. Enter your age"
                maxLength={100}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />

      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.min"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Min <OptionalText />
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={field.value ?? ""}
                  onChange={(event) =>
                    field.onChange(toOptionalNumber(event.target.value))
                  }
                  placeholder="e.g. 0"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.max"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Max <OptionalText />
              </FormLabel>
              <FormControl>
                <Input
                  type="number"
                  inputMode="decimal"
                  step="any"
                  value={field.value ?? ""}
                  onChange={(event) =>
                    field.onChange(toOptionalNumber(event.target.value))
                  }
                  placeholder="e.g. 100"
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.step"
        render={({ field }) => (
          <FormItem>
            <FormLabel>
              Step <OptionalText />
            </FormLabel>
            <FormControl>
              <Input
                type="number"
                inputMode="decimal"
                step="any"
                value={field.value ?? ""}
                onChange={(event) =>
                  field.onChange(toOptionalNumber(event.target.value))
                }
                placeholder="1"
              />
            </FormControl>
            <FormDescription>
              Increment used by the − / + buttons and the slider. Defaults to 1.
            </FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.allowDecimals"
        render={({ field }) => (
          <FormItem className="flex items-center justify-between gap-4 rounded-xl border p-3">
            <div className="space-y-1">
              <FormLabel htmlFor="number-allow-decimals">
                Allow decimals
              </FormLabel>
              <FormDescription>
                Let respondents enter values like 4.5.
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                id="number-allow-decimals"
                checked={field.value ?? false}
                onCheckedChange={field.onChange}
                aria-label="Allow decimals"
              />
            </FormControl>
          </FormItem>
        )}
      />

      <FormField
        control={formHook.control}
        name="fieldConfiguration.inputConfiguration.showSlider"
        render={({ field }) => (
          <FormItem className="flex items-center justify-between gap-4 rounded-xl border p-3">
            <div className="space-y-1">
              <FormLabel htmlFor="number-show-slider">Show slider</FormLabel>
              <FormDescription>
                {hasValidRange
                  ? "Respondents can drag a slider in addition to typing or stepping."
                  : "Set a min and a max (min less than max) to enable the slider."}
              </FormDescription>
            </div>
            <FormControl>
              <Switch
                id="number-show-slider"
                checked={hasValidRange && (field.value ?? false)}
                onCheckedChange={field.onChange}
                disabled={!hasValidRange}
                aria-label="Show slider"
              />
            </FormControl>
          </FormItem>
        )}
      />

      <div className="grid grid-cols-2 gap-4">
        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.prefix"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Prefix <OptionalText />
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  placeholder="e.g. ₹"
                  maxLength={12}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <FormField
          control={formHook.control}
          name="fieldConfiguration.inputConfiguration.suffix"
          render={({ field }) => (
            <FormItem>
              <FormLabel>
                Suffix <OptionalText />
              </FormLabel>
              <FormControl>
                <Input
                  {...field}
                  value={field.value ?? ""}
                  placeholder="e.g. %"
                  maxLength={12}
                />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </div>
    </>
  );
}
