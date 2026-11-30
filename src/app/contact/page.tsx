import { SiteFooter, SiteHeader } from "@/components/site-footer";
import { contactMessage } from "@/server/actions";

export const metadata = { title: "Contact" };

export default function ContactPage() {
  return (
    <div className="bg-cream-50">
      <SiteHeader />
      <main className="mx-auto max-w-[640px] px-6 py-16">
        <h1 className="text-[44px] leading-[50px] font-bold">Contact</h1>
        <p className="mt-3 text-secondary">Write to the desk. In local dev the note lands in the email log.</p>
        <form action={async (formData) => { "use server"; await contactMessage(String(formData.get("name") || ""), String(formData.get("email") || ""), String(formData.get("message") || "")); }} className="mt-8 space-y-3">
          <input name="name" placeholder="Name" className="h-11 w-full rounded-[6px] border border-cream-300 px-3" />
          <input name="email" type="email" required placeholder="Email" className="h-11 w-full rounded-[6px] border border-cream-300 px-3" />
          <textarea name="message" required placeholder="What do you need?" className="min-h-32 w-full rounded-[6px] border border-cream-300 px-3 py-2" />
          <button className="h-11 rounded-[10px] bg-green-600 px-5 text-white" type="submit">Send</button>
        </form>
      </main>
      <SiteFooter />
    </div>
  );
}
