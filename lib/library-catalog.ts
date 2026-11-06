import type { Book } from "./management";
const titles = `Charlotte's Web|E. B. White
The Secret Garden|Frances Hodgson Burnett
Matilda|Roald Dahl
The BFG|Roald Dahl
Charlie and the Chocolate Factory|Roald Dahl
James and the Giant Peach|Roald Dahl
Fantastic Mr Fox|Roald Dahl
The Witches|Roald Dahl
Danny, the Champion of the World|Roald Dahl
The Magic Finger|Roald Dahl
The Lion, the Witch and the Wardrobe|C. S. Lewis
Prince Caspian|C. S. Lewis
The Voyage of the Dawn Treader|C. S. Lewis
The Silver Chair|C. S. Lewis
The Horse and His Boy|C. S. Lewis
The Magician's Nephew|C. S. Lewis
The Last Battle|C. S. Lewis
The Hobbit|J. R. R. Tolkien
The Fellowship of the Ring|J. R. R. Tolkien
The Two Towers|J. R. R. Tolkien
The Return of the King|J. R. R. Tolkien
Harry Potter and the Philosopher's Stone|J. K. Rowling
Harry Potter and the Chamber of Secrets|J. K. Rowling
Harry Potter and the Prisoner of Azkaban|J. K. Rowling
Harry Potter and the Goblet of Fire|J. K. Rowling
Harry Potter and the Order of the Phoenix|J. K. Rowling
Harry Potter and the Half-Blood Prince|J. K. Rowling
Harry Potter and the Deathly Hallows|J. K. Rowling
Alice's Adventures in Wonderland|Lewis Carroll
Through the Looking-Glass|Lewis Carroll
The Wind in the Willows|Kenneth Grahame
Winnie-the-Pooh|A. A. Milne
The House at Pooh Corner|A. A. Milne
The Tale of Peter Rabbit|Beatrix Potter
The Tale of Benjamin Bunny|Beatrix Potter
The Tale of Jemima Puddle-Duck|Beatrix Potter
The Railway Children|E. Nesbit
Five Children and It|E. Nesbit
The Phoenix and the Carpet|E. Nesbit
The Story of the Treasure Seekers|E. Nesbit
Anne of Green Gables|L. M. Montgomery
Anne of Avonlea|L. M. Montgomery
Little Women|Louisa May Alcott
Little Men|Louisa May Alcott
Good Wives|Louisa May Alcott
Black Beauty|Anna Sewell
Heidi|Johanna Spyri
A Little Princess|Frances Hodgson Burnett
The Wonderful Wizard of Oz|L. Frank Baum
The Marvelous Land of Oz|L. Frank Baum
Treasure Island|Robert Louis Stevenson
Kidnapped|Robert Louis Stevenson
The Jungle Book|Rudyard Kipling
Just So Stories|Rudyard Kipling
Kim|Rudyard Kipling
The Adventures of Tom Sawyer|Mark Twain
Adventures of Huckleberry Finn|Mark Twain
The Prince and the Pauper|Mark Twain
Around the World in Eighty Days|Jules Verne
Twenty Thousand Leagues Under the Seas|Jules Verne
Journey to the Centre of the Earth|Jules Verne
The Mysterious Island|Jules Verne
Robinson Crusoe|Daniel Defoe
Gulliver's Travels|Jonathan Swift
The Swiss Family Robinson|Johann David Wyss
Peter Pan|J. M. Barrie
The Little Prince|Antoine de Saint-Exupery
The Velveteen Rabbit|Margery Williams
The Tale of Despereaux|Kate DiCamillo
Because of Winn-Dixie|Kate DiCamillo
The Miraculous Journey of Edward Tulane|Kate DiCamillo
Flora & Ulysses|Kate DiCamillo
Holes|Louis Sachar
Wonder|R. J. Palacio
Bridge to Terabithia|Katherine Paterson
The Giver|Lois Lowry
Number the Stars|Lois Lowry
The Phantom Tollbooth|Norton Juster
A Wrinkle in Time|Madeleine L'Engle
The Borrowers|Mary Norton
The Indian in the Cupboard|Lynne Reid Banks
The One and Only Ivan|Katherine Applegate
The Wild Robot|Peter Brown
The Wild Robot Escapes|Peter Brown
Stuart Little|E. B. White
The Trumpet of the Swan|E. B. White
The Penderwicks|Jeanne Birdsall
The Invention of Hugo Cabret|Brian Selznick
The Arrival|Shaun Tan
The Hundred Dresses|Eleanor Estes
The Very Hungry Caterpillar|Eric Carle
Brown Bear, Brown Bear, What Do You See?|Bill Martin Jr.
Where the Wild Things Are|Maurice Sendak
The Cat in the Hat|Dr. Seuss
Green Eggs and Ham|Dr. Seuss
The Lorax|Dr. Seuss
Oh, the Places You'll Go!|Dr. Seuss
The Snowy Day|Ezra Jack Keats
A Bear Called Paddington|Michael Bond
Paddington Abroad|Michael Bond
The Complete Tales of Beatrix Potter|Beatrix Potter
The Happy Prince and Other Tales|Oscar Wilde
Aesop's Fables|Aesop
Grimm's Fairy Tales|Jacob and Wilhelm Grimm
Andersen's Fairy Tales|Hans Christian Andersen
The Story of Doctor Dolittle|Hugh Lofting
The Voyages of Doctor Dolittle|Hugh Lofting
Swallows and Amazons|Arthur Ransome
Little House in the Big Woods|Laura Ingalls Wilder
Little House on the Prairie|Laura Ingalls Wilder`;
export const libraryCatalog: Book[] = titles.split("\n").map((line, i) => {
  const [title, author] = line.split("|");
  return {
    id: `catalog-${i + 1}`,
    title,
    author,
    isbn: "",
    copies: 3 + ((i * 7) % 9),
    category:
      i < 40
        ? "Fantasy & adventure"
        : i < 70
          ? "Classics"
          : i < 90
            ? "Contemporary fiction"
            : "Young readers",
    shelf: `${String.fromCharCode(65 + Math.floor(i / 20))}-${String((i % 20) + 1).padStart(2, "0")}`,
  };
});
const palettes = [
  ["#183f45", "#e0c986"],
  ["#36475f", "#e3c89d"],
  ["#8c4f46", "#f6dfb4"],
  ["#635174", "#ead3ae"],
  ["#53684c", "#e7d9af"],
  ["#a07136", "#fff0ce"],
];
const esc = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&apos;",
      })[c]!,
  );
/** Original editorial covers for the demo, not reproductions of publisher artwork. */
export function bookCover(book: Pick<Book, "title" | "author">) {
  const hash = [...book.title].reduce((n, c) => n + c.charCodeAt(0), 0),
    [bg, ink] = palettes[hash % palettes.length];
  const words = book.title.split(" "),
    lines: string[] = [];
  let line = "";
  for (const word of words) {
    if ((line + " " + word).trim().length > 19 && line) {
      lines.push(line);
      line = word;
    } else line = (line + " " + word).trim();
  }
  if (line) lines.push(line);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="430" viewBox="0 0 300 430"><rect width="300" height="430" fill="${bg}"/><rect x="12" width="3" height="430" fill="${ink}" opacity=".3"/><rect x="29" y="27" width="244" height="375" fill="none" stroke="${ink}" opacity=".45"/><path d="M80 130 Q150 50 220 130 Q150 210 80 130ZM105 130 Q150 80 195 130 Q150 180 105 130Z" fill="none" stroke="${ink}" stroke-width="1.4" opacity=".7"/><circle cx="150" cy="130" r="16" fill="${ink}" opacity=".65"/><text x="150" y="60" text-anchor="middle" font-family="Arial" font-size="9" letter-spacing="3" fill="${ink}">HORIZON LIBRARY</text><g fill="${ink}" text-anchor="middle" font-family="Georgia,serif" font-size="22">${lines
    .slice(0, 5)
    .map(
      (l, i) =>
        `<text x="150" y="${225 + i * 28 - lines.length * 7}">${esc(l)}</text>`,
    )
    .join(
      "",
    )}</g><path d="M125 333 H175" stroke="${ink}"/><text x="150" y="361" fill="${ink}" text-anchor="middle" font-family="Arial" font-size="${book.author.length > 25 ? 9 : 11}">${esc(book.author)}</text><text x="150" y="385" fill="${ink}" opacity=".65" text-anchor="middle" font-family="Arial" font-size="8" letter-spacing="2">READ · EXPLORE · DISCOVER</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
