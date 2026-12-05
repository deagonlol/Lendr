/**
 * Terms of Service and Privacy Policy text. DRAFT: written by the team to describe how the app
 * works today, not reviewed by a lawyer. Update `LEGAL_UPDATED` whenever the text changes.
 */

export const LEGAL_UPDATED = 'December 4, 2026';

/** Where people can reach the team about these policies. */
export const LEGAL_CONTACT = 'lendr.team@gmail.com';

export type LegalSection = { heading: string; body: string[] };
export type LegalDoc = { title: string; intro: string; sections: LegalSection[] };

const contactLine = LEGAL_CONTACT
  ? `Email us at ${LEGAL_CONTACT}.`
  : 'Use the Report button in the app to reach the team; a contact email is coming soon.';

export const TERMS: LegalDoc = {
  title: 'Terms of Service',
  intro:
    'Lendr is a student project that helps University of Texas students lend, rent, and sell clothes to each other. By browsing Lendr or creating an account, you agree to these terms.',
  sections: [
    {
      heading: 'Who can use Lendr',
      body: [
        'Anyone can browse listings without an account. To list, borrow, buy, chat, or save items, you need an account, which needs a valid UT email address (ending in utexas.edu). You must be at least 18 years old or have permission from a parent or guardian.',
        'One account per person. Keep your password private; you are responsible for what happens on your account.',
      ],
    },
    {
      heading: 'Listings',
      body: [
        'Only list clothes you own and have the right to lend or sell. Photos and descriptions must be accurate and your own.',
        'No counterfeit, stolen, unsafe, or prohibited items, and nothing offensive in photos, titles, or descriptions.',
        'By posting a listing, you let Lendr show its photos and details to other users in the app.',
      ],
    },
    {
      heading: 'Borrowing, renting, and buying',
      body: [
        'Lendr connects lenders and borrowers, and sellers and buyers; it is not a party to your agreement. For now, payment is arranged directly between users, and Lendr does not process or hold money.',
        'A borrow is up to 14 days. Borrowers offer a daily price, which can be more or less than the listed price; the lender accepts, declines, or counters. Buy requests work the same way, with a pickup spot, day, and time.',
        'Borrowers agree to return items on time, in the condition they received them. Lenders and sellers agree to hand over items as described, at the agreed time and place.',
        'Use the codes in the app to confirm each handoff: pickup and return for a borrow, and pickup for a purchase. You can also add photos of the item’s condition. Disputes about late returns, no-shows, or damage can be reported in the app, and the team may review them.',
      ],
    },
    {
      heading: 'Fees and charges',
      body: [
        'Lendr’s fee is paid by the borrower or buyer, so lenders and sellers keep their full price: 15% plus $1.50 for each borrow, and 10% plus $1.50 for each purchase. While Lendr is in beta, these fees are shown in the app but not charged. We will tell you in the app before we start charging them.',
        'Late returns: once a return is more than 2 hours late, the borrower owes the lender 1.5 times the daily price for each late day, up to the item’s value.',
        'Lost items: a borrower who loses an item owes the lender the amount shown when they requested it: the item’s buy price if it has one, or else the lender’s missing-item fee. Late fees stop there.',
        'These amounts are owed between users and paid directly to each other. The app shows what is owed; Lendr does not collect it.',
      ],
    },
    {
      heading: 'Community rules',
      body: [
        'Be respectful. No harassment, threats, hate speech, scams, or spam in chats, reviews, or listings.',
        'Reviews must reflect a real borrow and your honest experience.',
        'Meet in public places on or near campus. Lendr does not screen users or inspect items, so use your own judgment.',
      ],
    },
    {
      heading: 'Moderation and account limits',
      body: [
        'The team may remove content, issue strikes, restrict, or ban accounts that break these terms or put others at risk.',
        'You get a strike for a no-show the other person reports, for returning an item well past its due date, or for a report the team reviews and upholds. Counting strikes from the last 180 days: one is a warning, two limit your account for 7 days (you cannot list, request, or accept, and your listings are hidden), and three is a ban.',
        'Reports and appeals are first reviewed by an automated AI system, which can decide clear cases. Safety reports, anything that would ban an account, and unclear cases go to a person. You can appeal any strike, and a second appeal is always reviewed by a person.',
        'You can block anyone, and you can report users, listings, and individual messages.',
      ],
    },
    {
      heading: 'Deleting your account',
      body: [
        'You can delete your account at any time from Edit profile, as long as you have no upcoming or active borrows. See the Privacy Policy for what is removed.',
      ],
    },
    {
      heading: 'No warranty',
      body: [
        'Lendr is provided as is, while it is still being built. Features may change or stop working. To the extent the law allows, the Lendr team is not liable for lost, damaged, or misrepresented items, or for disputes between users.',
      ],
    },
    {
      heading: 'Changes',
      body: [
        'We may update these terms. If the changes are significant, we will tell you in the app. Continuing to use Lendr after an update means you accept the new terms.',
      ],
    },
    { heading: 'Contact', body: [contactLine] },
  ],
};

export const PRIVACY: LegalDoc = {
  title: 'Privacy Policy',
  intro: 'This explains what Lendr collects, why, who can see it, and how to delete it.',
  sections: [
    {
      heading: 'What we collect',
      body: [
        'Account: your name, UT email address, password (stored hashed by our sign-in provider), and optional profile photo and bio.',
        'Activity: listings and their photos, borrow, rental, and purchase requests and offers, pickup and return codes, condition photos taken at a handoff, chats, reviews, saved items, and closet shelves.',
        'Safety: reports you file (including any photos you attach as proof), blocks, and moderation history such as strikes.',
        'Photo search: when you search by photo, a smaller copy of the photo is sent to our photo search service, which compares it with listing photos. It is not saved. Listing photos are also turned into a numeric fingerprint, stored with the listing, so they can be found this way.',
        'Location: only if you tap "Show walking times", your phone shares your approximate location with the app to work out walking times to pickup spots. It stays on your phone and is never sent to us or stored.',
        'Reminders: pickup and return reminders are scheduled on your phone. We do not collect a device ID for notifications.',
        'Browsing without an account: we do not create a profile for you or track what you look at.',
      ],
    },
    {
      heading: 'How we use it',
      body: [
        'To run the app: showing listings, matching searches, handling requests, and delivering messages.',
        'To keep the community safe: limiting sign-up to UT email addresses, reviewing reports, and enforcing the Terms of Service.',
        'We do not sell your data, and we do not show ads.',
      ],
    },
    {
      heading: 'Who can see what',
      body: [
        'Anyone, including people who have not signed up, can see your name, profile photo, and live listings. Signed-in users can also see your bio, badges, and reviews of you. Your email address is never shown to other people.',
        'Chats are visible only to the people in them, and to the moderation team when a message is reported.',
        'A borrow or purchase, including its condition photos, is visible to the two people in it and to the moderation team.',
        'Your saved items and closet shelves are private to you. Other people only see how many people saved a listing, never who.',
        'Reports are visible to you and the moderation team, not to the person reported.',
        'AI review: reports and appeals, including the related chat messages, borrow details, and photos, are sent to an AI service (currently Google Gemini’s free tier) to help decide them. The provider may use what it receives to improve its services under its own terms.',
      ],
    },
    {
      heading: 'Where it is stored',
      body: [
        'Data is stored with Supabase, our database and file-hosting provider. Access is limited by database rules so each person can only reach what they are allowed to see.',
        'Photo search runs on a service we host with Render. The website is hosted by Vercel, which handles web traffic but does not receive your account data.',
      ],
    },
    {
      heading: 'Deleting your data',
      body: [
        'Deleting your account from Edit profile permanently removes your profile, listings, photos, saved items, and shelves. Some records tied to other people, such as completed borrows and reports, may be kept so the other person’s history stays accurate and safety reviews can finish.',
      ],
    },
    {
      heading: 'Students under 18',
      body: ['Lendr is meant for university students. If you are under 18, use it only with a parent or guardian’s permission.'],
    },
    {
      heading: 'Changes',
      body: ['If we change how we use your data in a significant way, we will tell you in the app first.'],
    },
    { heading: 'Contact', body: [contactLine] },
  ],
};
