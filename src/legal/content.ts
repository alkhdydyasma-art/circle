// Privacy policy and terms of service (Arabic & English).
// DRAFT: written to match how Circle actually processes data. It must be reviewed by a
// Saudi lawyer (PDPL) before launch — see launch plan task T1. Update LAST_UPDATED on change.

import type { Locale } from "@/i18n";

export const LAST_UPDATED = "2026-12-02";

export type LegalSection = { id: string; title: string; body: (string | string[])[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };

const privacyAr: LegalDoc = {
  title: "سياسة الخصوصية",
  intro:
    "توضح هذه السياسة كيف تجمع سيركل البيانات الشخصية وتستخدمها وتحميها، وفق نظام حماية البيانات الشخصية في المملكة العربية السعودية ولوائحه.",
  sections: [
    {
      id: "who",
      title: "من نحن ودورنا",
      body: [
        "سيركل منصة تقنية تقدّم لعيادات الأسنان موقعاً إلكترونياً وحجزاً أونلاين ولوحة تحكم وأتمتة للتذكير والتواصل.",
        [
          "لبيانات زوار موقع سيركل وممثلي العيادات (طلبات العرض وحسابات لوحة التحكم): سيركل هي جهة التحكم.",
          "لبيانات مرضى العيادات (الحجوزات والمواعيد وملفات المرضى): العيادة هي جهة التحكم، وسيركل جهة معالجة تعالج البيانات نيابة عن العيادة ووفق تعليماتها والعقد المبرم معها.",
        ],
      ],
    },
    {
      id: "data",
      title: "البيانات التي نجمعها",
      body: [
        [
          "طلب العرض التجريبي: اسم العيادة، المدينة، معلومات تشغيلية عامة، اسم الممثل وصفته، رقم الجوال، البريد الإلكتروني (اختياري).",
          "حسابات لوحة التحكم: البريد الإلكتروني، الصلاحية داخل العيادة، وسجل النشاط (مثل إضافة موعد أو تعديل إعدادات).",
          "الحجز من موقع العيادة أو واتساب: الاسم، رقم الجوال، الخدمة، الطبيب، الفرع، الموعد، وأي ملاحظة يكتبها المريض.",
          "ما تضيفه العيادة في ملف المريض: بيانات إدارية، وقد تضيف العيادة معلومات صحية (كالحساسية والتاريخ المرضي) لا يطّلع عليها إلا المالك والمدير والطبيب المعالج.",
          "بيانات تقنية ضرورية للأمان: عنوان IP بصيغة مشفّرة غير قابلة للاسترجاع لمنع إساءة الاستخدام.",
        ],
      ],
    },
    {
      id: "purposes",
      title: "أغراض المعالجة",
      body: [
        [
          "تقديم الخدمة للعيادة وتنفيذ العقد معها.",
          "إدارة المواعيد وإرسال التأكيد والتذكير وروابط التعديل للمرضى بتكليف من العيادة.",
          "التواصل مع العيادات المهتمة بناءً على موافقتها في نموذج الطلب.",
          "حماية المنصة ومنع الاحتيال والالتزام بالأنظمة.",
        ],
        "لا نبيع البيانات الشخصية ولا نستخدم بيانات المرضى للتسويق.",
      ],
    },
    {
      id: "location",
      title: "مكان حفظ البيانات",
      body: [
        "بيانات المرضى للعيادات المشتركة (الحجوزات والمواعيد والملفات) ونسخها الاحتياطية تُحفظ على خوادم داخل المملكة العربية السعودية، ولا نشغّل أي عيادة ببيانات مرضى حقيقيين قبل توفر ذلك.",
        "الموقع العام وبيئة العرض التجريبي — ومنها طلبات العروض وحسابات العرض — مستضافة حالياً لدى مزوّدي استضافة سحابية خارج المملكة (Vercel وSupabase)، ولا تحتوي بيانات مرضى حقيقيين.",
      ],
    },
    {
      id: "sharing",
      title: "مشاركة البيانات ومقدمو الخدمات",
      body: [
        [
          "واتساب (Meta): لإرسال رسائل التأكيد والتذكير. قد تُعالَج هذه الرسائل خارج المملكة، لذلك نرسل الحد الأدنى فقط: الاسم، اسم العيادة، موعد الزيارة، الفرع، ورابط إدارة الموعد — دون ذكر العلاج أو أي معلومة صحية.",
          "المساعد الذكي على واتساب (عند تفعيله للعيادة): يُبلَّغ المريض بذلك في بداية المحادثة، ويقتصر على المواعيد والمعلومات العامة عن العيادة، ولا يطلب معلومات صحية ولا يقدّم نصائح طبية.",
          "مزوّد الذكاء الاصطناعي (Anthropic): عند تفعيل المساعد الذكي تُرسل رسائل المحادثة إليه لصياغة الرد، وتُعالَج خارج المملكة. نرسل نص المحادثة فقط دون الملف الطبي، ووفق شروط المزوّد التجارية لا تُستخدم لتدريب نماذجه، وتستطيع العيادة إيقاف المساعد في أي وقت.",
          "بوابة الدفع (ميسّر): لمعالجة مدفوعات اشتراك العيادات فقط، ولا تمر عبرها بيانات المرضى.",
          "الجهات الحكومية: عند وجود طلب نظامي ملزم.",
        ],
      ],
    },
    {
      id: "security",
      title: "حماية البيانات",
      body: [
        [
          "تشفير الاتصال بالكامل (HTTPS).",
          "عزل بيانات كل عيادة على مستوى قاعدة البيانات، فلا يطّلع مستخدم إلا على بيانات عيادته.",
          "صلاحيات حسب الدور (مالك، مدير، طبيب، استقبال)، والملف الطبي لا يظهر للاستقبال.",
          "جلسات دخول محمية، وروابط دعوة وإدارة مواعيد عشوائية تُحفظ مشفّرة وتنتهي صلاحيتها.",
          "سجل نشاط لكل تغيير، ونسخ احتياطي دوري.",
        ],
      ],
    },
    {
      id: "retention",
      title: "مدة الاحتفاظ",
      body: [
        [
          "طلبات العرض: حتى 24 شهراً من آخر تواصل، ما لم تطلب الحذف قبل ذلك.",
          "بيانات العيادات وحساباتها: طوال مدة الاشتراك، ثم حسب ما تتطلبه الأنظمة.",
          "بيانات المرضى: حسب تعليمات العيادة والأنظمة المنظمة للسجلات الصحية. عند انتهاء الاشتراك نسلّم العيادة بياناتها ثم نحذفها من المنصة وفق العقد.",
        ],
      ],
    },
    {
      id: "rights",
      title: "حقوقك",
      body: [
        "لك وفق نظام حماية البيانات الشخصية: حق العلم بكيفية معالجة بياناتك، وحق الوصول إليها والحصول على نسخة منها، وحق تصحيحها، وحق طلب إتلافها، وحق العدول عن موافقتك.",
        "إن كنت مريضاً في إحدى العيادات فتواصل مع العيادة مباشرة، وسنساعدها في تنفيذ طلبك. ولبقية الطلبات تواصل معنا عبر بيانات التواصل أدناه.",
      ],
    },
    {
      id: "cookies",
      title: "ملفات الارتباط",
      body: [
        "نستخدم ملفات ضرورية فقط: جلسة تسجيل الدخول للوحة التحكم، وتفضيلات العرض مثل الوضع الليلي. لا نستخدم ملفات إعلانية أو تتبع من أطراف ثالثة.",
      ],
    },
    {
      id: "changes",
      title: "التعديلات والتواصل",
      body: [
        "قد نحدّث هذه السياسة، وننشر تاريخ آخر تحديث أعلى الصفحة، ونبلغ العيادات المشتركة بأي تغيير جوهري.",
      ],
    },
  ],
};

const privacyEn: LegalDoc = {
  title: "Privacy Policy",
  intro:
    "This policy explains how Circle collects, uses and protects personal data, in line with the Saudi Personal Data Protection Law (PDPL) and its regulations.",
  sections: [
    {
      id: "who",
      title: "Who we are and our role",
      body: [
        "Circle is a technology platform giving dental clinics a website, online booking, a dashboard and messaging automation.",
        [
          "For visitors to Circle's website and clinic representatives (demo requests, dashboard accounts), Circle is the controller.",
          "For clinics' patient data (bookings, appointments, patient records), the clinic is the controller and Circle is a processor acting on the clinic's behalf, under its instructions and our contract.",
        ],
      ],
    },
    {
      id: "data",
      title: "Data we collect",
      body: [
        [
          "Demo requests: clinic name, city, general operating details, the representative's name and role, mobile number, optional email.",
          "Dashboard accounts: email, role within the clinic, and an activity log (e.g. adding an appointment or changing settings).",
          "Bookings from a clinic website or WhatsApp: name, mobile number, service, doctor, branch, time and any note the patient writes.",
          "What a clinic adds to a patient file: administrative details, and possibly health information (allergies, history) visible only to owners, managers and the treating doctor.",
          "Security data: IP addresses in irreversibly hashed form, to prevent abuse.",
        ],
      ],
    },
    {
      id: "purposes",
      title: "Why we process it",
      body: [
        [
          "To provide the service to clinics and perform our contract.",
          "To manage appointments and send confirmations, reminders and change links to patients on the clinic's behalf.",
          "To contact interested clinics, based on their consent in the request form.",
          "To protect the platform, prevent fraud and meet legal obligations.",
        ],
        "We do not sell personal data and never use patient data for marketing.",
      ],
    },
    {
      id: "location",
      title: "Where data is stored",
      body: [
        "Patient data of subscribed clinics (bookings, appointments and records) and its backups are stored on servers inside Saudi Arabia; no clinic goes live with real patient data before that is in place.",
        "The public website and the demo environment — including demo requests and demo accounts — are currently hosted by cloud providers outside the Kingdom (Vercel and Supabase) and hold no real patient data.",
      ],
    },
    {
      id: "sharing",
      title: "Sharing and service providers",
      body: [
        [
          "WhatsApp (Meta), to send confirmations and reminders. These may be processed outside the Kingdom, so we send only the minimum: name, clinic, visit time, branch and the appointment link — never the treatment or any health information.",
          "The WhatsApp AI assistant (when enabled for a clinic): patients are told at the start of the chat; it handles appointments and general clinic information only, never asks for health information and never gives medical advice.",
          "AI provider (Anthropic): when the assistant is enabled, chat messages are sent to it to draft replies and are processed outside the Kingdom. Only the conversation text is sent, never the medical record; under the provider's commercial terms it is not used to train its models, and the clinic can switch the assistant off at any time.",
          "Payment gateway (Moyasar): processes clinics' subscription payments only; no patient data passes through it.",
          "Authorities, when legally required.",
        ],
      ],
    },
    {
      id: "security",
      title: "How we protect data",
      body: [
        [
          "Encrypted connections (HTTPS) throughout.",
          "Each clinic's data is isolated at the database level; users only ever see their own clinic.",
          "Role-based access (owner, manager, doctor, reception); medical records are hidden from reception.",
          "Protected sign-in sessions; random invitation and appointment links stored hashed and expiring.",
          "An activity log of every change, and regular backups.",
        ],
      ],
    },
    {
      id: "retention",
      title: "Retention",
      body: [
        [
          "Demo requests: up to 24 months after last contact, unless you ask us to delete them sooner.",
          "Clinic data and accounts: for the subscription, then as the law requires.",
          "Patient data: per the clinic's instructions and health-record regulations. When a subscription ends we hand the clinic its data, then delete it from the platform per the contract.",
        ],
      ],
    },
    {
      id: "rights",
      title: "Your rights",
      body: [
        "Under the PDPL you have the right to be informed, to access and obtain a copy of your data, to correct it, to request its destruction, and to withdraw consent.",
        "If you are a clinic's patient, contact the clinic directly and we will help it fulfil your request. For anything else, contact us below.",
      ],
    },
    {
      id: "cookies",
      title: "Cookies",
      body: ["We only use essential cookies: the dashboard sign-in session and display preferences such as dark mode. No advertising or third-party tracking cookies."],
    },
    { id: "changes", title: "Changes and contact", body: ["We may update this policy; the last-updated date appears at the top, and subscribed clinics are told about material changes."] },
  ],
};

const termsAr: LegalDoc = {
  title: "شروط الاستخدام",
  intro: "تنظّم هذه الشروط استخدام منصة سيركل من قبل العيادات وفرقها. وتكمّلها شروط العقد الموقّع مع كل عيادة، وتُقدَّم عليها عند التعارض.",
  sections: [
    { id: "service", title: "الخدمة", body: ["توفر سيركل للعيادة موقعاً إلكترونياً، وحجزاً أونلاين، ولوحة تحكم، وأدوات أتمتة للتأكيد والتذكير والتواصل، وفق الباقة المشترك بها."] },
    {
      id: "accounts",
      title: "الحسابات والمسؤوليات",
      body: [
        [
          "تُنشأ الحسابات بدعوة، وتتحمل العيادة مسؤولية منح الصلاحيات لفريقها وسحبها.",
          "تتحمل العيادة صحة المعلومات المنشورة في موقعها (الخدمات، الأسعار، الأطباء، أوقات الدوام).",
          "على المستخدم الحفاظ على سرية كلمة المرور وإبلاغنا فوراً عن أي استخدام غير مصرح به.",
        ],
      ],
    },
    {
      id: "patients",
      title: "بيانات المرضى",
      body: [
        "العيادة هي جهة التحكم في بيانات مرضاها، وتلتزم بالحصول على الأساس النظامي لمعالجتها وإبلاغ مرضاها. وتعالج سيركل هذه البيانات بصفتها جهة معالجة وفق سياسة الخصوصية والعقد.",
      ],
    },
    {
      id: "assistant",
      title: "المساعد الذكي",
      body: ["المساعد الذكي أداة لتنظيم المواعيد والإجابة عن المعلومات العامة للعيادة، ولا يقدّم تشخيصاً أو نصيحة طبية، ويحوّل الاستفسارات الطبية إلى فريق العيادة."],
    },
    {
      id: "use",
      title: "الاستخدام المقبول",
      body: [["عدم استخدام المنصة لإرسال رسائل غير مرغوبة أو محتوى مخالف للأنظمة.", "عدم محاولة الوصول لبيانات عيادة أخرى أو تعطيل المنصة.", "الالتزام بسياسات واتساب للأعمال عند استخدام الرسائل.", "رقم واتساب الأعمال وحسابه يُسجَّلان باسم العيادة ويبقيان ملكاً لها، وتُدفع رسوم Meta من حسابها."]],
    },
    {
      id: "fees",
      title: "الرسوم",
      body: ["تبدأ العيادة بتجربة مجانية مدتها 14 يوماً بدون أي دفع. بعدها يكون الاشتراك الشهري حسب الباقة المختارة (الانطلاقة 799 ريال، النمو 1,299 ريال، والتوسّع حسب الاتفاق) ما لم يُتفق كتابياً على غير ذلك، ويُدفع مقدماً عبر بوابة الدفع ميسّر ويتجدد شهرياً، أو سنوياً بخصم يعادل شهرين. تكاليف رسائل واتساب لدى Meta تُحتسب على حساب العيادة ما لم يُتفق على غير ذلك. الإلغاء والاسترجاع وفق سياسة الاسترجاع والإلغاء."],
    },
    {
      id: "availability",
      title: "توفر الخدمة",
      body: ["نبذل العناية المعقولة لإتاحة المنصة باستمرار، وقد تتوقف مؤقتاً للصيانة أو لأسباب خارجة عن إرادتنا، ونبلغ العيادات مسبقاً بالصيانة المجدولة قدر الإمكان."],
    },
    {
      id: "ip",
      title: "الملكية الفكرية",
      body: ["المنصة وقوالبها وبرمجياتها ملك لسيركل. ومحتوى العيادة (شعارها ونصوصها وصورها وبياناتها) ملك للعيادة، وتمنح سيركل حق استخدامه لتقديم الخدمة فقط."],
    },
    {
      id: "end",
      title: "إنهاء الاشتراك",
      body: ["عند انتهاء الاشتراك أو إنهائه تُسلَّم العيادة نسخة من بياناتها بصيغة قابلة للاستخدام، ثم تُحذف من المنصة وفق العقد وسياسة الخصوصية."],
    },
    {
      id: "liability",
      title: "حدود المسؤولية",
      body: ["في حدود ما يسمح به النظام، لا تتجاوز مسؤولية سيركل عن أي مطالبة قيمة الرسوم التي دفعتها العيادة خلال الأشهر الثلاثة السابقة للمطالبة."],
    },
    { id: "law", title: "النظام الواجب التطبيق", body: ["تخضع هذه الشروط لأنظمة المملكة العربية السعودية، وتختص الجهات القضائية المختصة في المملكة بالنظر في أي نزاع."] },
  ],
};

const termsEn: LegalDoc = {
  title: "Terms of Service",
  intro: "These terms govern use of the Circle platform by clinics and their teams. They complement each clinic's signed contract, which prevails in case of conflict.",
  sections: [
    { id: "service", title: "The service", body: ["Circle provides a clinic website, online booking, a dashboard and automation for confirmations, reminders and messaging, according to the subscribed plan."] },
    {
      id: "accounts",
      title: "Accounts and responsibilities",
      body: [["Accounts are created by invitation; the clinic is responsible for granting and revoking its team's access.", "The clinic is responsible for the accuracy of what its website publishes (services, prices, doctors, hours).", "Users must keep passwords confidential and tell us immediately about any unauthorised use."]],
    },
    { id: "patients", title: "Patient data", body: ["The clinic is the controller of its patients' data and is responsible for its lawful basis and for informing patients. Circle processes that data as a processor under the privacy policy and the contract."] },
    { id: "assistant", title: "The AI assistant", body: ["The assistant organises appointments and answers general clinic questions. It gives no diagnosis or medical advice and hands clinical questions to the clinic's team."] },
    { id: "use", title: "Acceptable use", body: [["No spam or unlawful content.", "No attempts to access another clinic's data or disrupt the platform.", "Follow WhatsApp Business policies when messaging.", "The WhatsApp Business number and account are registered in the clinic's name and remain its property; Meta's fees are paid from its account."]] },
    { id: "fees", title: "Fees", body: ["Clinics start with a 14-day free trial with no payment. After that the monthly price depends on the plan (Launch SAR 799, Growth SAR 1,299, Scale as agreed) unless agreed otherwise in writing, paid in advance through the Moyasar payment gateway and renewed monthly — or yearly with two months free. WhatsApp messaging costs charged by Meta are billed to the clinic's account unless agreed otherwise. Cancellations and refunds follow the refund & cancellation policy."] },
    { id: "availability", title: "Availability", body: ["We take reasonable care to keep the platform available; it may pause for maintenance or reasons beyond our control, and we announce scheduled maintenance in advance where possible."] },
    { id: "ip", title: "Intellectual property", body: ["The platform, its templates and software belong to Circle. Clinic content (logo, text, images, data) belongs to the clinic, which grants Circle the right to use it only to provide the service."] },
    { id: "end", title: "Ending a subscription", body: ["When a subscription ends, the clinic receives a usable copy of its data, which is then deleted from the platform per the contract and privacy policy."] },
    { id: "liability", title: "Limitation of liability", body: ["To the extent the law allows, Circle's liability for any claim is limited to the fees the clinic paid in the three months before the claim."] },
    { id: "law", title: "Governing law", body: ["These terms are governed by the laws of the Kingdom of Saudi Arabia, and its competent courts have jurisdiction over any dispute."] },
  ],
};


const refundAr: LegalDoc = {
  title: "سياسة الاسترجاع والإلغاء",
  intro: "توضح هذه السياسة كيف يُلغى اشتراك العيادة في سيركل ومتى يُسترد المبلغ. تنطبق على المدفوعات الإلكترونية عبر بوابة الدفع ميسّر.",
  sections: [
    {
      id: "plan",
      title: "التجربة والباقات والدفع",
      body: [
        "تبدأ كل عيادة بتجربة مجانية مدتها 14 يوماً بدون دفع وبدون بطاقة، ولا يُخصم أي مبلغ خلالها. إذا لم تشترك العيادة بعد التجربة يتوقف حسابها دون أي التزام.",
        "بعد التجربة يكون الاشتراك حسب الباقة: الانطلاقة 799 ريال، النمو 1,299 ريال شهرياً، والتوسّع حسب الاتفاق. يُدفع مقدماً ويتجدد تلقائياً ما لم يُلغَ، ويمكن الدفع سنوياً بخصم يعادل شهرين.",
        "عرض المؤسسين: أول 10 عيادات تحصل على باقة النمو بسعر 999 ريال شهرياً ثابت لمدة سنة من بدء الاشتراك المدفوع، مع إعداد كامل بدون رسوم.",
      ],
    },
    {
      id: "cancel",
      title: "الإلغاء",
      body: [[
        "تقدر العيادة تلغي اشتراكها في أي وقت برسالة على البريد أو واتساب سيركل.",
        "يسري الإلغاء في نهاية الشهر المدفوع، وتبقى الخدمة متاحة حتى ذلك التاريخ، ولا يُخصم أي مبلغ بعده.",
        "عند انتهاء الاشتراك نسلّم العيادة نسخة من بياناتها بصيغة قابلة للاستخدام، ثم تُحذف وفق سياسة الخصوصية.",
      ]],
    },
    {
      id: "refund",
      title: "حالات استرداد المبلغ",
      body: [[
        "استرداد كامل لأول دفعة إذا طلبت العيادة الإلغاء خلال 7 أيام من الدفع.", "عند الدفع السنوي: استرداد الأشهر الكاملة المتبقية إذا أُلغي الاشتراك خلال أول 30 يوماً.",
        "استرداد كامل لأي مبلغ خُصم بالخطأ أو مكرراً.",
        "استرداد جزئي بنسبة الأيام المتبقية إذا تعذّر تقديم الخدمة بسبب خلل من جهتنا لم يُعالج خلال 72 ساعة من إبلاغنا.",
      ]],
    },
    {
      id: "no-refund",
      title: "حالات لا يُسترد فيها المبلغ",
      body: [[
        "الأيام المستخدمة من الشهر الحالي عند الإلغاء لأسباب لا تتعلق بخلل في الخدمة.",
        "تكاليف رسائل واتساب لدى Meta، لأنها تُدفع لطرف ثالث.",
      ]],
    },
    {
      id: "how",
      title: "طريقة الاسترداد ومدته",
      body: ["يُعاد المبلغ إلى وسيلة الدفع نفسها عبر ميسّر خلال 14 يوم عمل من الموافقة على الطلب، وقد يختلف وقت ظهوره في الحساب حسب البنك المُصدِر للبطاقة."],
    },
    {
      id: "contact",
      title: "تقديم الطلب",
      body: ["أرسل طلب الإلغاء أو الاسترداد مع اسم العيادة ورقم العملية إلى البريد أو واتساب سيركل الظاهرين أسفل الصفحة، ونرد خلال يومي عمل."],
    },
  ],
};

const refundEn: LegalDoc = {
  title: "Refund & Cancellation Policy",
  intro: "This policy explains how a clinic cancels its Circle subscription and when payments are refunded. It applies to online payments through the Moyasar payment gateway.",
  sections: [
    { id: "plan", title: "Trial, plans and payment", body: [
      "Every clinic starts with a 14-day free trial with no payment and no card; nothing is charged during the trial. If the clinic does not subscribe afterwards, its account simply stops with no obligation.",
      "After the trial the price depends on the plan: Launch SAR 799, Growth SAR 1,299 per month, Scale as agreed. Paid in advance and renewed automatically unless cancelled; yearly billing gives two months free.",
      "Founding offer: the first 10 clinics get the Growth plan at SAR 999 per month, locked for one year from the start of the paid subscription, with full setup at no charge.",
    ] },
    { id: "cancel", title: "Cancellation", body: [["A clinic can cancel at any time by e-mail or WhatsApp to Circle.", "Cancellation takes effect at the end of the paid month; the service stays available until then and nothing more is charged.", "When the subscription ends we hand the clinic a usable copy of its data, which is then deleted per the privacy policy."]] },
    { id: "refund", title: "When you get a refund", body: [["Full refund of the first payment if the clinic cancels within 7 days of paying.", "Yearly billing: refund of the remaining full months if cancelled within the first 30 days.", "Full refund of any amount charged by mistake or twice.", "Pro-rata refund of the remaining days if the service could not be provided because of a fault on our side not fixed within 72 hours of being reported."]] },
    { id: "no-refund", title: "When payments are not refunded", body: [["Days already used in the current month when cancelling for reasons other than a service fault.", "WhatsApp messaging costs charged by Meta, as they are paid to a third party."]] },
    { id: "how", title: "How and when", body: ["Refunds go back to the original payment method through Moyasar within 14 business days of approval; the time to appear on a statement depends on the card's issuing bank."] },
    { id: "contact", title: "Making a request", body: ["Send cancellation or refund requests with the clinic name and transaction number to Circle's e-mail or WhatsApp shown at the bottom of the page; we reply within two business days."] },
  ],
};

export type LegalDocName = "privacy" | "terms" | "refund";
const DOCS = { privacy: { ar: privacyAr, en: privacyEn }, terms: { ar: termsAr, en: termsEn }, refund: { ar: refundAr, en: refundEn } };
export const getLegal = (doc: LegalDocName, lang: Locale): LegalDoc => DOCS[doc][lang];
