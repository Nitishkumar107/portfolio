"use client";

import { motion } from "motion/react";
import { Mic, Calendar, MapPin } from "lucide-react";

interface Speaking {
  _id: string;
  title: string | null;
  event?: string | null;
  date?: string | null;
  description?: string | null;
}

interface SpeakingCardsProps {
  speakingList: Speaking[];
}

export function SpeakingCards({ speakingList }: SpeakingCardsProps) {
  const formatDate = (dateString: string) => {
    if (!dateString) return "";
    return new Date(dateString).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <section id="speaking" className="py-20 bg-background overflow-hidden">
      <div className="container mx-auto px-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-center mb-16"
        >
          <h2 className="text-4xl md:text-5xl font-bold mb-4 bg-clip-text text-transparent bg-gradient-to-r from-primary to-purple-600 pb-2">
            Speaking Engagements
          </h2>
          <p className="text-lg text-muted-foreground max-w-2xl mx-auto">
            Sharing knowledge and experiences with the community.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8 max-w-4xl mx-auto">
          {speakingList.map((talk: Speaking, index: number) => (
            <motion.div
              key={talk._id}
              initial={{ opacity: 0, x: index % 2 === 0 ? -20 : 20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, delay: index * 0.1 }}
              className="group bg-card rounded-2xl p-8 shadow-sm border border-primary/10 hover:shadow-xl hover:shadow-primary/5 transition-all duration-300 relative overflow-hidden"
            >
              <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-bl-full -mr-8 -mt-8 transition-all group-hover:bg-primary/10"></div>

              <div className="flex items-start gap-6 relative z-10">
                <div className="p-4 bg-primary/10 rounded-2xl text-primary group-hover:scale-110 transition-transform duration-300 shadow-inner">
                  <Mic className="w-8 h-8" />
                </div>
                <div className="flex-grow">
                  <h3 className="text-xl font-bold mb-2 group-hover:text-primary transition-colors">
                    {talk.title}
                  </h3>
                  {talk.event && (
                    <p className="text-primary font-medium mb-4 flex items-center gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary"></span>
                      {talk.event}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-sm text-muted-foreground mb-4 bg-secondary/30 p-3 rounded-lg border border-secondary/50">
                    {talk.date && (
                      <div className="flex items-center gap-2">
                        <Calendar className="w-4 h-4 text-primary" />
                        <span>{formatDate(talk.date)}</span>
                      </div>
                    )}
                  </div>

                  {talk.description && (
                    <p className="text-muted-foreground text-sm leading-relaxed">
                      {talk.description}
                    </p>
                  )}
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
