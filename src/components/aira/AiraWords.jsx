import React from 'react';
import { motion } from 'framer-motion';

/** The letter, the smart book note and the parents' words that were on the old home page. */
const AiraWords = () => (
    <>
      {/* App Narrative Section */}
      <section className="py-20 px-4 bg-white/50">
        <div className="max-w-4xl mx-auto text-center">
          <motion.div initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} viewport={{ once: true }}>
            <h2 className="text-4xl font-bold mb-8 bg-gradient-to-r from-purple-500 to-indigo-500 bg-clip-text text-transparent">
              A Timeless Gift for Your Child
            </h2>
            <p className="text-lg text-gray-700 leading-relaxed mb-12 italic">
              "My dearest child, as I watch you grow, I realize that these moments are fleeting treasures. I am writing this journal to capture the magic of our journey together, the laughter, the firsts, and the quiet joy of simply being with you. This book is more than just words; it is a legacy of love, a gift I am crafting for you to hold close when you are older. Let us preserve these memories today, so they may light up your tomorrow."
            </p>

            <div className="mt-16 text-left bg-gradient-to-br from-violet-50 to-indigo-50 p-8 rounded-3xl border border-indigo-100 shadow-sm">
              <h3 className="text-2xl font-bold mb-4 text-app-gray-900">
                A Living, Breathing Smart Book
              </h3>
              <p className="text-lg text-gray-700 leading-relaxed">
                Airabook transforms your writing into a <strong>Smart Book</strong>. It's not just for reading; it's for interacting. You can ask your book questions, and it will answer you naturally, pulling from the memories and knowledge you've shared.
              </p>
              <p className="text-lg text-gray-700 leading-relaxed mt-4">
                Whether you're a parent preserving family history or a student mastering a new subject, your book becomes an interactive companion—ready to teach, remind, and engage with you in a whole new way.
              </p>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Words from the Authors */}
      <section className="py-20 px-4 bg-app-gray-50">
        <div className="max-w-6xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 50 }} whileInView={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} viewport={{ once: true }} className="text-center mb-16">
            <h2 className="text-4xl font-bold mb-4 bg-gradient-to-r from-purple-500 to-indigo-500 bg-clip-text text-transparent">
              Words from the Authors
            </h2>
            <p className="text-lg text-gray-700 max-w-2xl mx-auto">
              See how writing a book helped these parents capture their journey. Airabook isn't just for memories; it's a powerful tool to learn and master any subject by writing your own books.
            </p>
          </motion.div>

          <div className="grid md:grid-cols-2 gap-12">
            {/* Mommy's Page */}
            <motion.div
              initial={{ opacity: 0, rotateY: -10 }}
              whileInView={{ opacity: 1, rotateY: 0 }}
              transition={{ duration: 0.8 }}
              viewport={{ once: true }}
              className="bg-white rounded-r-2xl rounded-l-sm p-8 shadow-2xl border-l-4 border-app-gray-200 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-bl from-gray-100 to-transparent opacity-50 pointer-events-none"></div>
              <div className="flex flex-col items-center text-center">
                <img className="w-24 h-24 rounded-full mb-6 object-cover shadow-md border-2 border-violet-100" alt="Aira's mother" src="https://horizons-cdn.hostinger.com/9f98afdb-ea6b-4dee-964a-89258405ca0c/img_8253-JjTzj.JPEG" />
                <h3 className="text-xl font-serif font-bold text-gray-900 mb-2">Mommy's Note</h3>
                <p className="text-violet-600 text-sm font-medium mb-6 uppercase tracking-wider">The Author</p>
                <p className="text-gray-700 leading-relaxed font-serif text-lg italic">
                  "Writing this book was a journey of rediscovery. It allowed me to pause time and truly appreciate the fleeting moments of motherhood. Airabook made it effortless to turn my scattered thoughts and phone photos into a cohesive story that I can now hold in my hands. It's the most precious gift I could ever give to my daughter and to myself."
                </p>
              </div>
            </motion.div>

            {/* Daddy's Page */}
            <motion.div
              initial={{ opacity: 0, rotateY: 10 }}
              whileInView={{ opacity: 1, rotateY: 0 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              viewport={{ once: true }}
              className="bg-white rounded-l-2xl rounded-r-sm p-8 shadow-2xl border-r-4 border-app-gray-200 relative overflow-hidden group"
            >
              <div className="absolute top-0 left-0 w-16 h-16 bg-gradient-to-br from-gray-100 to-transparent opacity-50 pointer-events-none"></div>
              <div className="flex flex-col items-center text-center">
                <img className="w-24 h-24 rounded-full mb-6 object-cover shadow-md border-2 border-indigo-100" alt="Aira's father" src="https://horizons-cdn.hostinger.com/9f98afdb-ea6b-4dee-964a-89258405ca0c/img_9205-ZrG3l.jpeg" />
                <h3 className="text-xl font-serif font-bold text-gray-900 mb-2">Daddy's Dedication</h3>
                <p className="text-indigo-600 text-sm font-medium mb-6 uppercase tracking-wider">The Co-Author</p>
                <p className="text-gray-700 leading-relaxed font-serif text-lg italic">
                  "I wanted to leave something behind for Aira, something more than just digital files. Writing this book helped me articulate feelings I didn't know how to express. It's amazing how the act of writing helps you understand your own experiences better. Whether it's a journal or a guide on a complex topic, this platform makes the process incredibly rewarding."
                </p>
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </>
);

export default AiraWords;
