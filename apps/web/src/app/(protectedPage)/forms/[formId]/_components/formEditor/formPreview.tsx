import { formSubmissionSchema } from "@convoform/db/src/schema";

import {
  EmptyCard,
  IllustrationImageEnum,
} from "@/components/common/emptyCard";
import { FormViewer } from "@/components/formViewer";

export const FormPreview = ({
  form,
  validationForm = form,
}: {
  form: any;
  /** Saved form used to reject truly invalid forms without hiding temporary draft edits. */
  validationForm?: any;
}) => {
  const validForm = formSubmissionSchema.safeParse(validationForm);
  const isValidForm = validForm.success;

  if (!form) {
    return <FormNotFound />;
  }
  if (!isValidForm) {
    console.log("Invalid form", validForm.error);

    return <InvalidForm />;
  }
  return <FormViewer />;
};

const InvalidForm = () => (
  <EmptyCard
    title="Unable to preview form"
    description="The form cannot be previewed due to empty form or invalid fields."
    illustration={IllustrationImageEnum.MessyDoodle}
  />
);

const FormNotFound = () => (
  <p className="text-muted-foreground">Form not found</p>
);
