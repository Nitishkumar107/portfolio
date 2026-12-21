"use client";

import {
  FileDown,
  Github,
  Globe,
  Linkedin,
  Mail,
  MapPin,
  Phone,
  Send,
  Twitter,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

interface Contact {
  email: string | null;
  phone?: string | null;
  address?: string | null;
  socialLinks?: { platform?: string | null; url?: string | null }[] | null;
}

interface ContactContentProps {
  contact: Contact;
}

export function ContactContent({ contact }: ContactContentProps) {
  const [formState, setFormState] = useState({
    name: "",
    email: "",
    message: "",
    website: "", // honeypot
  });
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSubmitted, setIsSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...formState, consent: true }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Could not send your message");
      setIsSubmitted(true);
      setFormState({ name: "", email: "", message: "", website: "" });
      setTimeout(() => setIsSubmitted(false), 5000);
    } catch (err) {
      setError(
        `${err instanceof Error ? err.message : "Could not send your message"}${contact.email ? ` You can also email ${contact.email}.` : ""}`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const getSocialIcon = (platform: string) => {
    switch (platform.toLowerCase()) {
      case "github":
        return <Github className="w-5 h-5" />;
      case "linkedin":
        return <Linkedin className="w-5 h-5" />;
      case "twitter":
        return <Twitter className="w-5 h-5" />;
      default:
        return <Globe className="w-5 h-5" />;
    }
  };

  return (
    <section
      id="contact"
      className="py-20 bg-background overflow-hidden relative"
    >
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_bottom_left,_var(--tw-gradient-stops))] from-primary/10 via-background to-background"></div>
      <div className="absolute top-0 right-0 w-1/3 h-1/3 bg-purple-500/10 rounded-full blur-3xl"></div>

      <div className="container mx-auto px-6 relative z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Get In Touch
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Let's discuss your next project or just say hello.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-12 max-w-5xl mx-auto">
          <motion.div
            initial={{ opacity: 0, x: -50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.2 }}
          >
            <div className="bg-card/50 backdrop-blur-sm rounded-2xl p-8 shadow-lg border border-primary/10 h-full relative overflow-hidden">
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8"></div>

              <h3 className="text-2xl font-bold mb-6">Let's Connect</h3>
              <p className="text-muted-foreground mb-8 leading-relaxed">
                I'm currently open to new opportunities and collaborations.
                Whether you have a question or just want to say hi, I'll try my
                best to get back to you!
              </p>

              <div className="space-y-6">
                {contact.email && (
                  <Link
                    href={`mailto:${contact.email}`}
                    className="flex items-center gap-4 text-muted-foreground hover:text-primary transition-all group"
                  >
                    <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform shadow-inner">
                      <Mail className="w-6 h-6" />
                    </div>
                    <span className="text-lg font-medium">{contact.email}</span>
                  </Link>
                )}

                {contact.phone && (
                  <Link
                    href={`tel:${contact.phone}`}
                    className="flex items-center gap-4 text-muted-foreground hover:text-primary transition-all group"
                  >
                    <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform shadow-inner">
                      <Phone className="w-6 h-6" />
                    </div>
                    <span className="text-lg font-medium">{contact.phone}</span>
                  </Link>
                )}

                {contact.address && (
                  <div className="flex items-center gap-4 text-muted-foreground group">
                    <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform shadow-inner">
                      <MapPin className="w-6 h-6" />
                    </div>
                    <span className="text-lg font-medium">
                      {contact.address}
                    </span>
                  </div>
                )}

                <a
                  href="/resume.pdf?download=1"
                  download
                  className="flex items-center gap-4 text-muted-foreground hover:text-primary transition-all group"
                >
                  <div className="p-3 bg-primary/10 rounded-xl text-primary group-hover:scale-110 transition-transform shadow-inner">
                    <FileDown className="w-6 h-6" />
                  </div>
                  <span>
                    <span className="block text-lg font-medium">
                      Download my résumé (PDF)
                    </span>
                    <span className="block text-sm">
                      Always generated from my latest experience
                    </span>
                  </span>
                </a>
              </div>

              {contact.socialLinks && contact.socialLinks.length > 0 && (
                <div className="mt-12 pt-8 border-t border-border/50">
                  <h4 className="font-semibold mb-4 text-sm uppercase tracking-wider text-muted-foreground">
                    Follow Me
                  </h4>
                  <div className="flex gap-4">
                    {contact.socialLinks.map(
                      (
                        link: { platform?: string | null; url?: string | null },
                        index: number,
                      ) => (
                        <Link
                          key={link.url ?? `${link.platform}-${index}`}
                          href={link.url || "#"}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-3 bg-secondary hover:bg-primary hover:text-primary-foreground rounded-xl transition-all duration-300 hover:-translate-y-1 shadow-sm"
                        >
                          {getSocialIcon(link.platform || "")}
                        </Link>
                      ),
                    )}
                  </div>
                </div>
              )}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 50 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, delay: 0.4 }}
          >
            <div className="bg-card/80 backdrop-blur-md rounded-2xl p-8 shadow-xl border border-primary/10 h-full relative overflow-hidden">
              <div className="absolute bottom-0 left-0 w-24 h-24 bg-primary/5 rounded-tr-full -ml-6 -mb-6"></div>

              <form onSubmit={handleSubmit} className="space-y-6 relative z-10">
                <div>
                  <label
                    htmlFor="name"
                    className="block text-sm font-medium mb-2 ml-1"
                  >
                    Name
                  </label>
                  <input
                    type="text"
                    id="name"
                    value={formState.name}
                    onChange={(e) =>
                      setFormState({ ...formState, name: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                    placeholder="Your Name"
                    required
                    suppressHydrationWarning
                  />
                </div>
                <div>
                  <label
                    htmlFor="email"
                    className="block text-sm font-medium mb-2 ml-1"
                  >
                    Email
                  </label>
                  <input
                    type="email"
                    id="email"
                    value={formState.email}
                    onChange={(e) =>
                      setFormState({ ...formState, email: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all"
                    placeholder="your@email.com"
                    required
                    suppressHydrationWarning
                  />
                </div>
                <div>
                  <label
                    htmlFor="message"
                    className="block text-sm font-medium mb-2 ml-1"
                  >
                    Message
                  </label>
                  <textarea
                    id="message"
                    rows={4}
                    value={formState.message}
                    onChange={(e) =>
                      setFormState({ ...formState, message: e.target.value })
                    }
                    className="w-full px-4 py-3 rounded-xl border bg-background/50 focus:outline-none focus:ring-2 focus:ring-primary/50 focus:border-primary/50 transition-all resize-none"
                    placeholder="Hello, I'd like to talk about..."
                    required
                    suppressHydrationWarning
                  ></textarea>
                </div>
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="hidden"
                  value={formState.website}
                  onChange={(e) =>
                    setFormState({ ...formState, website: e.target.value })
                  }
                />
                <p className="text-xs text-muted-foreground ml-1">
                  By sending, you agree that I may reply to you about your
                  message. Your details are stored privately.{" "}
                  <Link
                    href="/architect"
                    className="text-primary hover:underline"
                  >
                    Have a project? Get an instant AI solution design.
                  </Link>
                </p>
                {error && (
                  <p role="alert" className="text-sm text-destructive ml-1">
                    {error}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={isSubmitting || isSubmitted}
                  className={`w-full py-4 rounded-xl font-bold text-lg transition-all duration-300 flex items-center justify-center gap-2 ${
                    isSubmitted
                      ? "bg-green-500 text-white"
                      : "bg-gradient-to-r from-primary to-purple-600 text-primary-foreground hover:opacity-90 hover:shadow-lg hover:shadow-primary/20 hover:scale-[1.02]"
                  }`}
                >
                  {isSubmitting ? (
                    "Sending..."
                  ) : isSubmitted ? (
                    "Message Sent!"
                  ) : (
                    <>
                      Send Message
                      <Send className="w-5 h-5" />
                    </>
                  )}
                </button>
              </form>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
