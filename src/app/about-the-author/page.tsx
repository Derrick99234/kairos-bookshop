import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About the Author | Kairos Bookshop",
  description:
    "Dr. Isaiah Macwealth, also known as Isaiah Wealth, is a lover of Jesus, a renowned author, philanthropist, and Senior Pastor of Gospel Pillars Intl. Churches worldwide.",
};

// Text is word for word from kairosbookshop.org/about-the-author.
const firstPart = [
  "Called a prophet of God, his daily aim is to seek alignment with Heaven to deliver revelatory teachings, prophecies and exhortations right from the heart of the Father to people, nations, tongues, and kings as seen in Revelation 10:11.",
  "At the heart of His ministry is a deep pursuit of God and an unwavering commitment to the advancement of His Kingdom. His life is marked by devotion to prayer, the study of the Word, and a continual seeking of the Lord for divine revelation and direction. Through his teachings, prophetic ministry, and numerous books, he has unveiled deep mysteries of the Kingdom, bringing profound spiritual truths into clear understanding. His message consistently calls believers beyond the surface into deeper intimacy with God, greater spiritual understanding, and a life wholly yielded to the purposes of the Kingdom.",
];

const secondPart = [
  "On November 11th, 2023, Dr. Macwealth launched his international ministry headquarters, the Ark of Light for all Nations, which has become a Gospel hotspot and an acclaimed mega church in Ikeja area of Lagos, hosting thousands of worshippers weekly and housing a Food and Emergency Bank, known as the Ark Food Bank, a food sanctuary and an emergency response centre in Lagos providing communities across West and Southern Africa with free food, clothing, and emergency supplies.",
  "In March 2026, in a bold and strategic move to make church more accessible to a wider audience, Prophet Macwealth launched 8 new churches in a single day—including The Hebron, Gospel Pillars Church Lekki, which now serves as the church’s headquarters in Lagos. Since its inauguration, The Hebron has quickly become renowned for its vibrant worship, dynamic atmosphere of prayer, and a thriving community of faith across the island axis of Lagos.",
  "Dr. Macwealth is also passionate to see revival in the United Kingdom as revealed to him by the Lord, for which he works tirelessly and for which he founded the Revival UK Mission (RUM), which is active in missionary training programs and church planting all over the UK and Europe. His mission also plants churches in 5 continents of the world in anticipation of Christ’s second coming, according to Matt 24:14 which serves as the foundation of his efforts. The Prophet lives in Lagos Nigeria with his wife and his sons.",
];

const body = "m-0 text-[16.5px] lg:text-lg leading-[1.72] lg:leading-[1.75] text-[#3d3a55]";

export default function AboutTheAuthor() {
  return (
    <main className="bg-page text-ink">
      <div className="max-w-[1240px] mx-auto px-4 lg:px-8 pt-8 lg:pt-[72px] pb-16 lg:pb-28">
        <h1 className="lg:hidden font-display font-extrabold text-[40px] leading-[1.04] tracking-[-0.025em] mb-6">About the Author</h1>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] gap-8 lg:gap-20 items-start">
          {/* Portrait */}
          <figure className="m-0 lg:sticky lg:top-28 flex flex-col gap-4 lg:gap-[22px]">
            <div className="relative pl-5 pb-5 lg:pl-7 lg:pb-7">
              <div aria-hidden="true" className="absolute left-0 bottom-0 w-[78%] h-[82%] bg-ink-deep rounded-[22px] lg:rounded-[28px]" />
              <div aria-hidden="true" className="absolute left-5 bottom-5 lg:left-7 lg:bottom-7 w-[34px] h-[34px] lg:w-[46px] lg:h-[46px] -ml-[17px] -mb-[17px] lg:-ml-[23px] lg:-mb-[23px] bg-secondary rounded-full" />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/isaiah-macwealth.jpg"
                alt="Prophet Isaiah Macwealth"
                width={900}
                height={1350}
                className="relative block w-full aspect-[683/1024] object-cover object-top rounded-[18px] lg:rounded-[22px] shadow-[0_30px_60px_-28px_rgba(26,14,110,0.55)]"
              />
            </div>
            <figcaption className="pl-5 lg:pl-7 flex items-center gap-3 lg:gap-3.5">
              <span aria-hidden="true" className="w-[26px] lg:w-8 h-[3px] bg-secondary rounded-sm" />
              <span className="font-display text-lg lg:text-xl font-bold text-ink">Prophet Isaiah Macwealth</span>
            </figcaption>
          </figure>

          {/* Story */}
          <article className="flex flex-col gap-[22px] lg:gap-[26px]">
            <h1 className="hidden lg:block font-display font-extrabold text-[64px] leading-[1.02] tracking-[-0.025em] mb-1.5">About the Author</h1>

            <p className="m-0 text-lg lg:text-[21px] leading-[1.62] text-ink">
              Dr. Isaiah Macwealth, also known as Isaiah Wealth, is a lover of Jesus, a renowned author, philanthropist, and Senior Pastor of Gospel Pillars Intl. Churches worldwide. He is also the founder of the OneSound Revival Fellowship which runs a TV house, a Bible College, and Charity foundation.
            </p>
            {firstPart.map((p) => <p key={p.slice(0, 24)} className={body}>{p}</p>)}

            <div aria-hidden="true" className="flex items-center gap-2 lg:gap-2.5 my-1.5 lg:my-2.5">
              <span className="flex-1 h-px bg-line" />
              <span className="w-[7px] h-[7px] lg:w-2 lg:h-2 rounded-full bg-lilac" />
              <span className="w-[7px] h-[7px] lg:w-2 lg:h-2 rounded-full bg-primary" />
              <span className="w-[7px] h-[7px] lg:w-2 lg:h-2 rounded-full bg-secondary" />
              <span className="flex-1 h-px bg-line" />
            </div>

            {secondPart.map((p) => <p key={p.slice(0, 24)} className={body}>{p}</p>)}

            <div className="mt-2 lg:mt-3.5">
              <a
                href="https://isaiahwealthministries.co.uk/about-isaiah-macwealth/"
                target="_blank"
                rel="noopener noreferrer"
                className="flex lg:inline-flex items-center justify-center gap-2.5 h-[52px] lg:h-[54px] px-[26px] rounded-[14px] bg-primary text-white text-base font-semibold hover:bg-[#25168a] transition-colors"
              >
                Learn More
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">arrow_outward</span>
              </a>
            </div>
          </article>
        </div>
      </div>
    </main>
  );
}
