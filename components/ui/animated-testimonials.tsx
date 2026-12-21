"use client";

import {
  IconArrowLeft,
  IconArrowRight,
  IconStar,
  IconBrandLinkedin,
  IconQuote,
} from "@tabler/icons-react";
import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

type Testimonial = {
  quote: string;
  name: string;
  designation: string;
  src: string;
  rating: number;
  companyLogo?: string;
  linkdinUrl?: string;
};

export const AnimatedTestimonials = ({
  testimonials,
  autoplay = false,
}: {
  testimonials: Testimonial[];
  autoplay?: boolean;
}) => {
  const [active, setActive] = useState(0);

  const handleNext = () => {
    setActive((prev) => (prev + 1) % testimonials.length);
  };

  const handlePrev = () => {
    setActive((prev) => (prev - 1 + testimonials.length) % testimonials.length);
  };

  const isActive = (index: number) => {
    return index === active;
  };

  useEffect(() => {
    if (autoplay) {
      const interval = setInterval(handleNext, 8000); // Increased duration for better readability
      return () => clearInterval(interval);
    }
  }, [autoplay]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-12 font-sans antialiased">
      <div className="relative grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">
        {/* Image Section */}
        <div className="relative h-[400px] w-full flex items-center justify-center">
          <AnimatePresence mode="wait">
            {testimonials.map(
              (testimonial, index) =>
                isActive(index) && (
                  <motion.div
                    key={testimonial.src}
                    initial={{ opacity: 0, scale: 0.9, rotate: -5 }}
                    animate={{ opacity: 1, scale: 1, rotate: 0 }}
                    exit={{ opacity: 0, scale: 1.1, rotate: 5 }}
                    transition={{ duration: 0.5, ease: "easeInOut" }}
                    className="absolute inset-0 flex items-center justify-center"
                  >
                    <div className="relative w-full max-w-md aspect-square">
                      <div className="absolute inset-0 bg-gradient-to-tr from-primary/20 to-purple-500/20 rounded-3xl blur-2xl transform rotate-6 scale-95 z-0"></div>
                      <img
                        src={testimonial.src}
                        alt={testimonial.name}
                        draggable={false}
                        className="h-full w-full rounded-3xl object-cover object-center shadow-2xl relative z-10 border-2 border-white/10"
                      />
                    </div>
                  </motion.div>
                ),
            )}
          </AnimatePresence>
        </div>

        {/* Content Section */}
        <div className="flex flex-col justify-center relative z-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={active}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.4 }}
              className="flex flex-col"
            >
              <div className="mb-6">
                <IconQuote className="w-12 h-12 text-primary/20 mb-4 rotate-180" />
                <p className="text-xl md:text-2xl font-medium text-foreground leading-relaxed italic">
                  "{testimonials[active].quote}"
                </p>
              </div>

              <div className="flex items-center gap-1 mb-6">
                {[...Array(5)].map((_, i) => (
                  <IconStar
                    key={i}
                    className={`w-5 h-5 ${i < testimonials[active].rating ? "text-yellow-400 fill-yellow-400" : "text-gray-300 dark:text-gray-700"}`}
                  />
                ))}
              </div>

              <div className="flex items-center justify-between border-t border-border/50 pt-6">
                <div>
                  <h3 className="text-2xl font-bold text-foreground">
                    {testimonials[active].name}
                  </h3>
                  <p className="text-muted-foreground font-medium">
                    {testimonials[active].designation}
                  </p>
                </div>

                <div className="flex items-center gap-4">
                  {testimonials[active].companyLogo && (
                    <img
                      src={testimonials[active].companyLogo}
                      alt="Company Logo"
                      className="h-8 object-contain opacity-80 grayscale hover:grayscale-0 transition-all duration-300"
                    />
                  )}
                  {testimonials[active].linkdinUrl && (
                    <a
                      href={testimonials[active].linkdinUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-muted-foreground hover:text-primary transition-colors"
                    >
                      <IconBrandLinkedin size={28} />
                    </a>
                  )}
                </div>
              </div>
            </motion.div>
          </AnimatePresence>

          {/* Navigation Buttons */}
          <div className="flex gap-4 mt-8">
            <button
              onClick={handlePrev}
              className="group flex h-12 w-12 items-center justify-center rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground transition-all duration-300 shadow-sm hover:shadow-lg"
              aria-label="Previous testimonial"
            >
              <IconArrowLeft className="h-6 w-6 transition-transform duration-300 group-hover:-translate-x-1" />
            </button>
            <button
              onClick={handleNext}
              className="group flex h-12 w-12 items-center justify-center rounded-full bg-secondary hover:bg-primary hover:text-primary-foreground transition-all duration-300 shadow-sm hover:shadow-lg"
              aria-label="Next testimonial"
            >
              <IconArrowRight className="h-6 w-6 transition-transform duration-300 group-hover:translate-x-1" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
