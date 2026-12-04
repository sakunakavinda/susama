import { Link } from 'react-router-dom';
import { HiArrowRight } from 'react-icons/hi2';

export default function About() {
  return (
    <div className="flex-1 min-h-screen bg-[#FAF8F5] text-stone-900">
      {/* Top Banner */}
      <section className="relative bg-gray-950 text-white pt-32 pb-20 sm:pt-36 sm:pb-24 px-4 sm:px-6 lg:px-8 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-primary/15 via-transparent to-amber-500/10 pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center">
          <span className="inline-block text-xs font-bold tracking-[0.25em] uppercase text-brand-primary mb-4">
            Our Story
          </span>
          <h1 className="text-3xl sm:text-5xl font-heading font-bold tracking-tight text-white">
            Inspired by Nature, Crafted for Beauty
          </h1>
        </div>
      </section>

      {/* Story Content */}
      <section className="py-16 sm:py-24 px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto bg-white rounded-3xl shadow-sm border border-stone-200/70 p-8 sm:p-12 md:p-16 space-y-6 text-stone-700 text-base sm:text-lg leading-relaxed font-light">
          <p>
            In Sinhala, the word <strong className="font-semibold text-stone-900">Susámá</strong> carries a timeless feeling of beauty, elegance, harmony, and grace. That essence is the heart of everything we create.
          </p>
          <p>
            SUSÁMÁ was born from a simple belief: true hair care should work in harmony with nature—never against it. Rather than relying on harsh chemicals that strip away what makes your hair unique, we craft gentle, sulfate-free botanical formulations designed to nourish every strand from root to tip.
          </p>
          <p>
            Whether you are embracing the natural bounce of your curls, seeking sleek, effortless silkiness, or refreshing your hair with delicate notes of sandalwood and rose, every SUSÁMÁ creation is made to elevate your daily ritual. From restorative keratin and argan oils to deeply hydrating shampoos, conditioners, and miracle masks, our range blends botanical wisdom with modern care.
          </p>

          <div className="pt-6 border-t border-stone-200/80 flex flex-col sm:flex-row items-center justify-between gap-6">
            <p className="text-xs sm:text-sm font-bold tracking-[0.2em] uppercase text-brand-primary">
              Natural Care • Healthy Hair • Lasting Beauty
            </p>
            <Link
              to="/products"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-gray-950 text-white text-xs font-bold tracking-widest uppercase hover:bg-brand-primary transition-colors"
            >
              Explore Collection <HiArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
