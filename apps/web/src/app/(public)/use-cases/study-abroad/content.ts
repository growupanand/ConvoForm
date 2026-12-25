import type { UseCaseContent } from "@/components/marketing/useCasePage";
import { studyAbroadArticlePath } from "@/lib/marketingPaths";

export const studyAbroadContent: UseCaseContent = {
  name: "Study abroad",
  tone: "blue",
  title: "Start counselling with the student's full story",
  lead: "Collect destination, course, intake, marks, budget and test status in one conversation. Students answer in their own words, and unclear answers get a follow-up.",
  ctaLabel: "Create a student intake form",
  heroExchange: {
    messages: [
      {
        from: "form",
        text: "What budget do you have in mind for your studies?",
      },
      { from: "person", text: "20" },
      {
        from: "follow-up",
        text: "Thanks! Is that in INR, and does 20 cover tuition only or living costs too?",
      },
      { from: "person", text: "20 lakh INR a year, incl. living" },
    ],
    field: "Budget",
    saved: "₹20 lakh per year, tuition + living",
  },
  problem: {
    title: "A name and phone number aren't enough to start",
    paragraphs: [
      "Most enquiries arrive with a name and a number. Country, course, intake, marks, budget and tests still have to come out on the first call.",
      "A standard form can ask for all six. But a budget of “20” doesn't say the currency or what it covers, and “not yet” is a status, not a score.",
    ],
  },
  clarifications: [
    {
      typed: "20",
      asks: "Is that in INR, and does it cover tuition only or living costs too?",
      saved: "₹20 lakh per year, tuition + living",
    },
    {
      typed: "8.2",
      asks: "Is that a CGPA out of 10, and for which qualification?",
      saved: "B.Tech, 8.2 CGPA out of 10",
    },
    {
      typed: "next year",
      asks: "Are you aiming for the January or the September intake?",
      saved: "September 2027",
    },
  ],
  fields: {
    title: "Six details your first call needs",
    intro:
      "This example uses six fields. Change the descriptions to match how your consultancy works.",
    items: [
      {
        name: "Destination",
        ask: "Preferred country, or that the student is still exploring",
        why: "A starting point that doesn't treat uncertainty as a bad lead",
        example: "Canada, UK",
      },
      {
        name: "Course",
        ask: "Subject area and level of study",
        why: "What the student wants to pursue",
        example: "Master's, Computer Science",
      },
      {
        name: "Intake",
        ask: "Start month or term, with the year",
        why: "How much time there is",
        example: "September 2027",
      },
      {
        name: "Marks",
        ask: "Latest qualification, marks or CGPA, and the grading scale",
        why: "Prepare for the academic part of the call",
        example: "B.Tech, 84%",
      },
      {
        name: "Budget",
        ask: "Approximate amount, currency, and whether it includes living costs",
        why: "Talk about affordability with real numbers",
        example: "₹20 lakh per year, tuition + living",
      },
      {
        name: "Tests",
        ask: "Which test, the score if taken, or how preparation is going",
        why: "Know what is ready and what needs planning",
        example: "IELTS not taken yet",
      },
    ],
    note: "A student who hasn't chosen a country or taken IELTS may still be worth a call. Write your fields so “not decided” and “not taken yet” are good answers.",
  },
  steps: {
    title: "Keep your questions. Change how you ask.",
    items: [
      {
        title: "Define the profile you need",
        body: "List the details and what makes each one usable: a currency, a grading scale, a year. Review the generated form before you share it.",
      },
      {
        title: "Share one link",
        body: "Put it on your website, in your social bio or in replies to enquiries. Offer the form in Hindi too, if your students prefer it.",
      },
      {
        title: "Read it before you call",
        body: "Open the summary, the answers and the conversation. Your counsellor then checks the details and discusses the options.",
      },
    ],
  },
  record: {
    title: "What your counsellor opens",
    lead: "Short, comparable values, with the whole conversation one glance away.",
    items: [
      { key: "Destination", value: "Canada, UK" },
      { key: "Course", value: "Master's, Computer Science" },
      { key: "Intake", value: "September 2027" },
      { key: "Marks", value: "B.Tech, 84%" },
      {
        key: "Budget",
        value: "₹20 lakh per year, tuition + living",
        highlighted: true,
      },
      { key: "Tests", value: "IELTS not taken yet" },
    ],
  },
  available: [
    "Describe what each answer should contain, and let AI word the questions.",
    "Publish a link. When an answer doesn't meet a field, ConvoForm can ask a follow-up.",
    "Offer the form in English and Hindi.",
    "Track which advisor or campaign a student came from with hidden fields.",
    "Send each finished profile to Google Sheets or a webhook.",
  ],
  notIncluded: [
    "ConvoForm doesn't rank or reject students, recommend universities, send WhatsApp messages or book appointments. Your team handles follow-up.",
    "AI can misunderstand an answer. Saved answers aren't verified academic records, proof of funds or an admissions assessment. Check important details with the student.",
  ],
  article: {
    title: "Why a follow-up is not a conditional branch",
    body: "A scripted branch chooses from questions you wrote. A ConvoForm follow-up is written for the answer it just received. The article walks through the budget example above.",
    quote:
      "Branching picks a path. A follow-up writes the question you didn't.",
    href: studyAbroadArticlePath,
  },
  faqTitle: "Questions from consultancy owners",
  faqs: [
    {
      question: "What should a study-abroad enquiry form collect?",
      answer:
        "Start with destination, course, intake, marks, budget and test status. Include enough detail to make the answers usable, such as the intake year, grading scale and budget currency. Collect only the personal information your team needs for follow-up.",
    },
    {
      question: "How is this different from a standard enquiry form?",
      answer:
        "A standard form collects values in fields. ConvoForm asks for those values through a conversation and can ask for clarification when an answer doesn't meet the field's requirements. You still control what is collected; the AI words the questions.",
    },
    {
      question: "Is this just conditional branching?",
      answer:
        "No. Conditional branching selects a question or path you've set up. ConvoForm writes a question from the current field and the conversation so far when an answer needs clarification, then continues through your fields. It doesn't run an open-ended counselling conversation or make admissions decisions.",
    },
    {
      question:
        "Can students answer if they haven't taken IELTS or chosen a country?",
      answer:
        "Yes, if you write the fields to accept that. “Not taken yet” or “still deciding” is useful to a counsellor. Test the form before sharing it, so it doesn't push for a score or a destination a student doesn't have.",
    },
    {
      question: "Can I use it for enquiries from Instagram or WhatsApp?",
      answer:
        "Yes. Share the form link in your bio or in replies, and students answer in their browser. ConvoForm doesn't run inside WhatsApp and doesn't send WhatsApp messages.",
    },
    {
      question: "Does ConvoForm automatically qualify or rank students?",
      answer:
        "No. It checks whether an answer meets a field's requirements, and it can label a finished conversation as a hot, warm or cold lead. The label describes the conversation. Your team decides who is ready to apply.",
    },
    {
      question: "Will it recommend universities or assess visa eligibility?",
      answer:
        "No. This form collects information. Your counsellors remain responsible for recommendations, current entry requirements and any visa guidance.",
    },
    {
      question: "Does it replace our CRM or follow-up process?",
      answer:
        "No. There's no built-in CRM connection. You can send finished responses to Google Sheets or to your own system through a webhook, and your team handles follow-up from there.",
    },
  ],
  closing: "What do you ask every student twice?",
};
