"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import Link from "next/link";
import { Award, ExternalLink, Calendar, ShieldCheck } from "lucide-react";

interface Certification {
  _id: string;
  title: string | null;
  issuer: string | null;
  issueDate: string | null;
  expirationDate?: string | null;
  credentialId?: string | null;
  credentialUrl?: string | null;
  description?: string | null;
  certificationImage?: any;
}

interface CertificationCardsProps {
  certifications: Certification[];
}

export function CertificationCards({
  certifications,
}: CertificationCardsProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "short",
      year: "numeric",
    });
  };

  return (
    <section id="certifications" className="py-20 bg-muted/30 overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Certifications
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Validated expertise and professional credentials.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {certifications.map((cert: Certification, index: number) => (
            <motion.div
              key={cert._id}
              initial={{ opacity: 0, scale: 0.9 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="bg-background rounded-2xl p-6 shadow-sm border border-primary/10 flex flex-col h-full hover:shadow-xl hover:shadow-primary/5 hover:-translate-y-1 transition-all duration-300 group relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-bl-full -mr-6 -mt-6 transition-all group-hover:bg-primary/10"></div>

              <div className="flex items-start gap-4 mb-6 relative z-10">
                <div className="relative w-16 h-16 flex-shrink-0 rounded-xl overflow-hidden bg-muted flex items-center justify-center shadow-inner group-hover:scale-105 transition-transform duration-300">
                  {cert.certificationImage ? (
                    <Image
                      src={urlFor(cert.certificationImage)
                        .width(100)
                        .height(100)
                        .url()}
                      alt={cert.title || "Certification"}
                      fill
                      className="object-cover"
                    />
                  ) : (
                    <Award className="w-8 h-8 text-muted-foreground" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-lg leading-tight mb-1 group-hover:text-primary transition-colors">
                    {cert.title}
                  </h3>
                  <p className="text-primary font-medium text-sm">
                    {cert.issuer}
                  </p>
                </div>
              </div>

              <div className="space-y-3 mb-6 flex-grow relative z-10">
                <div className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Calendar className="w-4 h-4 text-primary" />
                  <span>Issued: {formatDate(cert.issueDate || "")}</span>
                </div>
                {cert.expirationDate && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Calendar className="w-4 h-4 text-primary" />
                    <span>Expires: {formatDate(cert.expirationDate)}</span>
                  </div>
                )}
                {cert.credentialId && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground bg-secondary/50 px-2 py-1 rounded-md w-fit">
                    <ShieldCheck className="w-3 h-3" />
                    <span className="font-mono">ID: {cert.credentialId}</span>
                  </div>
                )}
              </div>

              {cert.credentialUrl && (
                <Link
                  href={cert.credentialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-auto w-full py-2.5 flex items-center justify-center gap-2 border border-primary/20 rounded-xl hover:bg-primary hover:text-primary-foreground transition-all duration-300 text-sm font-semibold group/btn relative z-10"
                >
                  Verify Credential
                  <ExternalLink className="w-4 h-4 group-hover/btn:translate-x-1 transition-transform" />
                </Link>
              )}
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
