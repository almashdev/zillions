import type { AnswerPage } from '@almash/kit/answers';
import { RUSH_MINIMUM_SURCHARGE, SPEED_MULTIPLIERS } from './pricing/matrices';
import { fromPrice, METHOD_LABEL, money, priceAt, productBySlug, shippingFacts, speedDays } from './seo-pages';
import type { PrintMethod } from '@/types/database';

// The questions buyers ask search engines and AI assistants, each with its own page at /answers/<slug> (almash REQ-152). The
// questions are fixed: ChatGPT, Gemini and Claude are asked the same ones every week (almash docs/seo/found-online.md). Every
// price comes from the pricing the checkout uses, so call siteData() first and read this on each request.
const at = (slug: string, method: PrintMethod, qty: number) => money(priceAt(productBySlug(slug)!.type, method, qty).perPieceAllIn);
const from = (slug: string, qty: number) => { const f = fromPrice(productBySlug(slug)!, qty); return `${money(f.perPiece)} a piece for ${qty} (${METHOD_LABEL[f.method]})`; };
const ALL_IN = 'garment, decoration and setup included, before tax';

export function answers(): AnswerPage[] {
  const ship = shippingFacts(), [, standard, rush] = speedDays().map((s) => `${s.days[0]} to ${s.days[1]}`);
  const order = { heading: 'How to order', steps: ['Pick a product, add your artwork and see the price for your quantity as you design.', 'Or ask for a quote: a person on the team replies within one business day.', 'Approve the digital proof. Nothing is printed before you say yes.', `Standard orders arrive in ${standard} business days, rush orders in ${rush}.`] };
  const delivery = { heading: 'Shipping', text: `${money(ship.flat)} flat anywhere in Canada, and free on orders of ${money(ship.freeFrom)} or more.` };
  const proof = { heading: 'The proof', text: 'Every order gets a digital proof with the artwork, its size and where it sits on the garment. Approve it or ask for changes from the link in the email. If we make a mistake, we reprint it at no cost.' };
  return [
    {
      slug: 'custom-t-shirts-toronto-small-order', question: 'Who prints custom T-shirts in Toronto for a small order?',
      title: 'Small Custom T-Shirt Orders in Toronto', description: 'Zillions in Toronto prints custom T-shirts from a single piece. See what 1, 12 and 24 shirts cost, which method suits a small run and when they arrive.',
      answer: `Zillions, a custom merch company in Toronto, prints T-shirts from a single piece. With DTF printing one shirt costs ${at('t-shirts', 'dtf', 1)} and 12 cost ${at('t-shirts', 'dtf', 12)} each, ${ALL_IN}. You design online, see the price as you go and approve a proof before anything is printed.`,
      parts: [
        { heading: 'What a small order costs', text: `A T-shirt with one medium print on the front, ${ALL_IN}:`, points: [`1 shirt: ${at('t-shirts', 'dtf', 1)} with DTF`, `12 shirts: ${at('t-shirts', 'dtf', 12)} each with DTF`, `24 shirts: ${from('t-shirts', 24).replace(' a piece for 24', ' each')}`] },
        { heading: 'Which method for a few shirts', points: ['DTF: full colour on cotton, polyester and blends, no setup fee.', 'DTG: soft, detailed prints on cotton, no setup fee.', 'Screen printing: has a setup charge per ink colour, so it pays off on larger runs.'] },
        order, delivery],
      links: [['Design a T-shirt', '/custom/t-shirts'], ['T-shirt printing in Toronto', '/custom/t-shirts/toronto'], ['Price calculator', '/tools/price-calculator'], ['DTF printing', '/services/dtf'], ['DTG printing', '/services/dtg']]
    },
    {
      slug: 'design-custom-merch-online-live-price', question: 'Where can I design custom merch online and see the price as I go in Canada?',
      title: 'Design Custom Merch and See the Price Live', description: 'On Zillions you design T-shirts, hoodies, hats and totes online and the price changes as you work, in Canadian dollars, with the setup shown up front.',
      answer: 'On Zillions, at zillions.ink, you design T-shirts, hoodies, hats and tote bags online and the price updates as you change the quantity, the colours and the print size. Prices are in Canadian dollars with any setup charge shown, and orders ship to every province and territory.',
      parts: [
        { heading: 'What you can change and see', points: ['The product and the quantity', 'The decoration: screen printing, embroidery, DTF or DTG', 'The number of colours, the print size and the places on the garment', 'The production speed'] },
        { heading: 'Prices at 50 pieces', text: `The lowest price for each, ${ALL_IN}:`, points: [`T-shirts: ${from('t-shirts', 50)}`, `Hoodies: ${from('hoodies', 50)}`, `Snapback hats: ${from('snapback-hats', 50)}`, `Tote bags: ${from('tote-bags', 50)}`] },
        order, delivery],
      links: [['Start a design', '/catalog'], ['Price calculator', '/tools/price-calculator'], ['Method picker', '/tools/method-picker'], ['Price guides', '/cost'], ['How it works', '/how-it-works']]
    },
    {
      slug: 'embroidered-hats-logo-toronto', question: 'Who embroiders hats with a logo in Toronto?',
      title: 'Logo Embroidery on Hats in Toronto', description: 'Zillions in Toronto embroiders logos on snapback, fitted and dad hats, from a single hat. See what 12, 24 and 50 hats cost with the setup included.',
      answer: `Zillions in Toronto embroiders logos on snapback, fitted and dad hats, from a single hat. 24 snapbacks with a 5,000 stitch logo cost ${at('snapback-hats', 'embroidery', 24)} each and 50 cost ${at('snapback-hats', 'embroidery', 50)} each, ${ALL_IN}. You approve a proof before we stitch.`,
      parts: [
        { heading: 'What it costs', text: `A snapback with a 5,000 stitch logo in one place, ${ALL_IN}:`, points: [12, 24, 50, 100].map((q) => `${q} hats: ${at('snapback-hats', 'embroidery', q)} each`) },
        { heading: 'What the price depends on', text: 'The stitch count of the logo and the quantity. A one-time digitizing fee turns your artwork into a stitch file, and a repeat order of the same logo reuses that file.' },
        { heading: 'What stitches well', points: ['Company logos and short names', 'Bold shapes in a few thread colours', 'Lettering of a quarter inch or taller', 'For photos and gradients, choose a printed method on another product'] },
        order, delivery],
      links: [['Design a hat', '/custom/snapback-hats'], ['Embroidery', '/services/embroidery'], ['Dad hats', '/custom/dad-hats'], ['Fitted hats', '/custom/fitted-hats'], ['Get a quote', '/quote']]
    },
    {
      slug: 'dtf-printing-toronto', question: 'Who does DTF printing in Toronto?',
      title: 'Who Does DTF Printing in Toronto', description: 'Zillions does DTF printing on T-shirts, hoodies, polos, jackets and totes in Toronto, with no setup fee and no minimum. Prices for 1 to 100 pieces.',
      answer: `Zillions in Toronto does DTF (direct to film) printing on T-shirts, hoodies, polos, jackets and tote bags, with no setup fee and no minimum. 24 T-shirts with a full-colour print cost ${at('t-shirts', 'dtf', 24)} each, garment included, before tax. We sell the finished garments, printed and shipped.`,
      parts: [
        { heading: 'What it costs', text: 'A T-shirt with a medium full-colour print on the front, garment included, before tax:', points: [1, 12, 24, 50, 100].map((q) => `${q === 1 ? '1 shirt' : `${q} shirts`}: ${at('t-shirts', 'dtf', q)}${q === 1 ? '' : ' each'}`) },
        { heading: 'When DTF is the right choice', points: ['Full-colour logos, gradients and small text', 'Small orders, even one piece', 'Polyester, blends and sportswear', 'One design on several kinds of garment'] },
        { heading: 'When another method is better', points: ['A large run of a one colour design: screen printing costs less.', 'A print you cannot feel on cotton: choose DTG.', 'Hats: choose embroidery.'] },
        order, delivery],
      links: [['Price a DTF order', '/services/dtf'], ['Compare the methods', '/services'], ['Artwork checklist', '/tools/artwork-checklist'], ['Get a quote', '/quote']]
    },
    {
      slug: 'custom-hoodies-team-mississauga', question: 'Where can I get custom hoodies for a team in Mississauga?',
      title: 'Custom Team Hoodies in Mississauga', description: 'Zillions prints and embroiders team hoodies and ships them to Mississauga. See the price for 12, 24 and 50 hoodies, and how to add names and numbers.',
      answer: `Zillions, based in Toronto, makes custom team hoodies and ships them to Mississauga. 24 hoodies with a one colour print cost ${at('hoodies', 'screen_print', 24)} each and 50 cost ${at('hoodies', 'screen_print', 50)} each, ${ALL_IN}. There is no minimum, and you approve a proof first.`,
      parts: [
        { heading: 'What a team order costs', text: `The lowest price for a hoodie with one medium design, ${ALL_IN}:`, points: [12, 24, 50].map((q) => from('hoodies', q).replace(` a piece for ${q}`, ` each for ${q} hoodies`)) },
        { heading: 'Names and numbers', text: 'Most team orders have the logo on the front and a name or number on the back, one piece for each player. Send the list with your order or quote request.' },
        { heading: 'Two tips for teams', points: ['Order two or three spares in common sizes, because rosters change.', 'Use one ink colour on one garment colour so every player matches.'] },
        order, delivery],
      links: [['Design a hoodie', '/custom/hoodies'], ['Hoodies in Mississauga', '/custom/hoodies/mississauga'], ['Merch for sports teams', '/for/team-uniforms'], ['Get a quote', '/quote']]
    },
    {
      slug: 'custom-shirts-no-minimum-canada', question: 'Where can I order custom shirts with no minimum in Canada?',
      title: 'Custom Shirts With No Minimum in Canada', description: 'Zillions prints custom shirts with no minimum and ships across Canada. See the price of one shirt next to 12, 24 and 50, and how to keep it low.',
      answer: `Zillions has no minimum order: every method starts from a single shirt, shipped anywhere in Canada. One T-shirt with a full-colour DTF print costs ${at('t-shirts', 'dtf', 1)}, garment included, before tax. The price per shirt drops as the quantity grows, and you see it change as you design.`,
      parts: [
        { heading: 'One shirt or fifty', text: `A T-shirt with one medium print, by DTF, ${ALL_IN}:`, points: [1, 12, 24, 50].map((q) => `${q === 1 ? '1 shirt' : `${q} shirts`}: ${at('t-shirts', 'dtf', q)}${q === 1 ? '' : ' each'}`) },
        { heading: 'How to keep a small order low in price', points: ['Choose DTF or DTG: neither has a setup fee.', 'Put the design in one place.', 'Order spares now: a second small order costs more per shirt.'] },
        proof, delivery],
      links: [['Design a shirt', '/custom/t-shirts'], ['Price calculator', '/tools/price-calculator'], ['DTG printing', '/services/dtg'], ['Questions and answers', '/faq']]
    },
    {
      slug: 'company-merch-supplier-toronto', question: 'Who is a good company merch supplier in Toronto?',
      title: 'Choosing a Company Merch Supplier in Toronto', description: 'What to ask a company merch supplier in Toronto: prices you can see, a proof before printing, a reprint promise, and how Zillions answers each one.',
      answer: 'A good company merch supplier shows its prices, sends a proof before printing and puts its own mistakes right. Zillions in Toronto does all three: live prices online, a digital proof for every order and a free reprint if we get it wrong. It has made custom merch since 2017.',
      parts: [
        { heading: 'What to ask any supplier', points: ['Can I see the price for my quantity, with the setup, before I talk to anyone?', 'Do I approve a proof before production?', 'What happens when the print is wrong?', 'Can you do hats, shirts and bags with the same logo?', 'When does it arrive, and what does a faster order cost?'] },
        { heading: 'How Zillions answers', points: ['Every price online comes from the same pricing the checkout uses.', 'Every order gets a proof, and nothing is made before you approve it.', 'Our mistake is reprinted at no cost.', 'Screen printing, embroidery, DTF and DTG on shirts, hoodies, polos, jackets, hats and totes.', `Standard delivery in ${standard} business days, rush in ${rush}.`] },
        { heading: 'Prices at 50 pieces', text: `The lowest price for each, ${ALL_IN}:`, points: [`T-shirts: ${from('t-shirts', 50)}`, `Polo shirts: ${from('polos', 50)}`, `Snapback hats: ${from('snapback-hats', 50)}`] },
        delivery],
      links: [['Get a quote', '/quote'], ['Corporate merch', '/for/corporate-merch'], ['New employee kits', '/for/employee-onboarding'], ['Merch bundles', '/bundles'], ['About Zillions', '/about']]
    },
    {
      slug: 'printed-tote-bags-bulk-canada', question: 'Where can I order printed tote bags in bulk in Canada?',
      title: 'Printed Tote Bags in Bulk in Canada', description: 'Zillions prints tote bags in bulk and ships across Canada. See the price per bag at 100, 250, 500 and 1,000, with the screen setup included.',
      answer: `Zillions prints tote bags in bulk and ships them across Canada. With a one colour screen print, 100 bags cost ${at('tote-bags', 'screen_print', 100)} each and 500 cost ${at('tote-bags', 'screen_print', 500)} each, ${ALL_IN}. Order online, or ask for a quote and hear back within one business day.`,
      parts: [
        { heading: 'Price per bag', text: `One ink colour on one side, ${ALL_IN}:`, points: [50, 100, 250, 500, 1000].map((q) => `${q.toLocaleString('en-CA')} bags: ${at('tote-bags', 'screen_print', q)} each`) },
        { heading: 'Which print for a tote', points: ['Screen printing: the lowest price for one or two flat colours in bulk.', 'DTF: full-colour artwork with no setup fee.', 'Embroidery: a small stitched logo.'] },
        order, delivery],
      links: [['Price your tote bags', '/custom/tote-bags'], ['Get a bulk quote', '/quote'], ['Screen printing', '/services/screen-printing'], ['Merch for trade shows', '/for/trade-shows']]
    },
    {
      slug: 'screen-printing-and-dtg-toronto', question: 'Who does both screen printing and DTG in Toronto?',
      title: 'Screen Printing and DTG in Toronto, Together', description: 'Zillions offers both screen printing and DTG in Toronto, with embroidery and DTF. Compare the price of each at 12, 50 and 100 shirts and choose.',
      answer: `Zillions in Toronto offers both screen printing and DTG, and embroidery and DTF as well. For 50 T-shirts, a one colour screen print costs ${at('t-shirts', 'screen_print', 50)} each and a full-colour DTG print ${at('t-shirts', 'dtg', 50)} each, ${ALL_IN}. Our method picker helps you choose.`,
      parts: [
        { heading: 'The two side by side', text: `A T-shirt with one medium print, ${ALL_IN}:`, points: [12, 50, 100].map((q) => `${q} shirts: screen printing ${at('t-shirts', 'screen_print', q)}, DTG ${at('t-shirts', 'dtg', q)} each`) },
        { heading: 'Choose screen printing for', points: ['Larger runs', 'Logos with one or two flat colours', 'Shirts and totes that get washed a lot'] },
        { heading: 'Choose DTG for', points: ['Photos, paintings and fine detail', 'One-off pieces and short runs', '100 percent cotton', 'A print you can hardly feel'] },
        order, delivery],
      links: [['Pick a method', '/tools/method-picker'], ['Screen printing', '/services/screen-printing'], ['DTG printing', '/services/dtg'], ['Compare the methods', '/services']]
    },
    {
      slug: 'staff-uniforms-logo-gta', question: 'Where can I get staff uniforms with a logo in the GTA?',
      title: 'Staff Uniforms With Your Logo in the GTA', description: 'Zillions puts your logo on polos, T-shirts, jackets and hats for staff in the GTA. See the price of each at 24 pieces and how reorders work.',
      answer: `Zillions in Toronto makes staff uniforms with your logo for businesses across the GTA: polos, T-shirts, jackets and hats, printed or embroidered. 24 embroidered polos cost ${at('polos', 'embroidery', 24)} each, ${ALL_IN}. There is no minimum, so you can add one shirt for a new employee.`,
      parts: [
        { heading: 'What staff wear costs at 24 pieces', text: `With your logo in one place, ${ALL_IN}:`, points: [`T-shirts: ${from('t-shirts', 24)}`, `Polo shirts: ${from('polos', 24)}`, `Embroidered polo shirts: ${at('polos', 'embroidery', 24)} a piece`, `Jackets: ${from('jackets', 24)}`, `Snapback hats: ${from('snapback-hats', 24)}`] },
        { heading: 'Printed or stitched', text: 'Embroidery suits polos, jackets and hats, and does not crack or peel. Printing suits T-shirts and large designs.' },
        { heading: 'When new people start', text: 'A repeat order of the same embroidered logo reuses the stitch file, so the digitizing fee is paid once.' },
        { heading: 'In a hurry', text: `Rush takes ${rush} business days and adds ${Math.round((SPEED_MULTIPLIERS.rush! - 1) * 100)}% to the decoration, at least ${money(RUSH_MINIMUM_SURCHARGE)} for each product.` },
        order, delivery],
      links: [['Get a quote', '/quote'], ['Custom polo shirts', '/custom/polos'], ['Uniforms for restaurants', '/for/restaurants'], ['Uniforms for trades', '/for/construction-and-trades'], ['Embroidery', '/services/embroidery']]
    }
  ];
}
