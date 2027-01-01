import { TabsContent } from "@convoform/ui";

type Props = {
  value: string;
  /** Off while there are no tabs, so the panel does not refer to one. */
  hasSwitch: boolean;
  children: React.ReactNode;
};

/**
 * What a period switch made of `Tabs` controls. One panel for every period, so
 * that its content stays and only the numbers change.
 */
export function PeriodPanel({ value, hasSwitch, children }: Props) {
  return (
    <TabsContent
      value={value}
      className="mt-0"
      // The content has links and buttons of its own to move to.
      tabIndex={undefined}
      {...(!hasSwitch && { role: undefined, "aria-labelledby": undefined })}
    >
      {children}
    </TabsContent>
  );
}
