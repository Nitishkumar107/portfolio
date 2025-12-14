"use client";

import { motion } from "motion/react";
import Image from "next/image";
import { urlFor } from "@/sanity/lib/image";
import { CheckCircle2, Briefcase, Clock, DollarSign } from "lucide-react";

interface Service {
  _id: string;
  title: string | null;
  excerpt?: string | null;
  description: any;
  icon?: any;
  category?: string | null;
  price?: string | null;
  duration?: string | null;
  features?: string[] | null;
  featured: boolean | null;
}

interface ServiceCardsProps {
  services: Service[];
}

export function ServiceCards({ services }: ServiceCardsProps) {
  return (
    <section id="services" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600">
            Services I Offer
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Professional solutions tailored to your needs.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          {services.map((service: Service, index: number) => (
            <motion.div
              key={service._id}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className={`group bg-card rounded-2xl p-8 shadow-sm border hover:shadow-2xl hover:shadow-primary/10 transition-all duration-300 flex flex-col relative overflow-hidden ${
                service.featured
                  ? "border-primary/50 ring-1 ring-primary/20"
                  : "border-primary/10"
              }`}
            >
              {service.featured && (
                <div className="absolute top-0 right-0 bg-primary text-primary-foreground text-xs font-bold px-3 py-1 rounded-bl-xl">
                  Featured
                </div>
              )}

              <div className="w-16 h-16 rounded-2xl bg-primary/10 flex items-center justify-center text-primary mb-6 relative overflow-hidden group-hover:scale-110 transition-transform duration-300 shadow-inner">
                {service.icon ? (
                  <Image
                    src={urlFor(service.icon).width(100).height(100).url()}
                    alt={service.title || "Service"}
                    fill
                    className="object-cover"
                  />
                ) : (
                  <Briefcase className="w-8 h-8" />
                )}
              </div>

              <h3 className="text-2xl font-bold mb-3 group-hover:text-primary transition-colors">
                {service.title}
              </h3>

              {service.excerpt && (
                <p className="text-muted-foreground mb-8 text-sm leading-relaxed">
                  {service.excerpt}
                </p>
              )}

              {service.features && service.features.length > 0 && (
                <ul className="space-y-4 mb-8 flex-grow">
                  {service.features.slice(0, 4).map((feature, i) => (
                    <li key={i} className="flex items-start gap-3 text-sm">
                      <div className="mt-0.5 w-5 h-5 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0">
                        <CheckCircle2 className="w-3 h-3 text-primary" />
                      </div>
                      <span className="text-muted-foreground">{feature}</span>
                    </li>
                  ))}
                </ul>
              )}

              <div className="pt-6 border-t border-border/50 mt-auto flex items-center justify-between">
                {service.price && (
                  <div className="flex items-center gap-2">
                    <div className="p-2 bg-secondary rounded-lg">
                      <DollarSign className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                        Starting at
                      </p>
                      <p className="font-bold text-lg">{service.price}</p>
                    </div>
                  </div>
                )}
                {service.duration && (
                  <div className="text-right flex items-center gap-2">
                    <div>
                      <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">
                        Duration
                      </p>
                      <p className="font-medium text-sm">{service.duration}</p>
                    </div>
                    <div className="p-2 bg-secondary rounded-lg">
                      <Clock className="w-4 h-4 text-primary" />
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
