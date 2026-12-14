use lopdf::encryption::crypt_filters::{Aes128CryptFilter, CryptFilter};
use lopdf::{Document, EncryptionState, EncryptionVersion, Object, ObjectId, Permissions};
use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;
use std::sync::Arc;

type R<T> = Result<T, String>;
fn e<E: std::fmt::Display>(x: E) -> String { x.to_string() }

pub fn open(path: &str, password: &str) -> R<Document> {
    Document::load_with_password(path, password).map_err(|err| {
        let m = err.to_string();
        let name = Path::new(path).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
        if m.to_lowercase().contains("password") { format!("{name}: wrong or missing password.") } else { format!("{name}: {m}") }
    })
}

fn save(mut doc: Document, out: &str) -> R<()> {
    doc.save(out).map_err(e)?;
    Ok(())
}

pub fn unlock(input: &str, password: &str, output: &str) -> R<()> {
    if input == output { return Err("Choose a different output file than the original.".into()); }
    let doc = open(input, password)?;
    if doc.is_encrypted() { return Err("Could not decrypt this PDF.".into()); }
    save(doc, output)
}

pub fn protect(input: &str, password: &str, output: &str) -> R<()> {
    if password.is_empty() { return Err("Enter a password.".into()); }
    let mut doc = open(input, "")?;
    if doc.trailer.get(b"ID").is_err() {
        let t = format!("{:?}{input}", std::time::SystemTime::now());
        let id = Object::string_literal(format!("{:016x}", t.bytes().fold(0u64, |h, b| h.wrapping_mul(131).wrapping_add(b as u64))));
        doc.trailer.set("ID", vec![id.clone(), id]);
    }
    let cf: Arc<dyn CryptFilter> = Arc::new(Aes128CryptFilter);
    let state = EncryptionState::try_from(EncryptionVersion::V4 {
        document: &doc,
        encrypt_metadata: true,
        crypt_filters: BTreeMap::from([(b"StdCF".to_vec(), cf)]),
        stream_filter: b"StdCF".to_vec(),
        string_filter: b"StdCF".to_vec(),
        owner_password: password,
        user_password: password,
        permissions: Permissions::all(),
    }).map_err(e)?;
    doc.encrypt(&state).map_err(e)?;
    save(doc, output)
}

/// "1-3,5,8-" -> sorted unique page numbers, each within 1..=n.
pub fn parse_pages(spec: &str, n: u32) -> R<Vec<u32>> {
    let mut set = BTreeSet::new();
    for part in spec.split(',').map(str::trim).filter(|p| !p.is_empty()) {
        let num = |s: &str| s.trim().parse::<u32>().map_err(|_| format!("Bad page range: '{part}'"));
        let (a, b) = match part.split_once('-') {
            None => { let x = num(part)?; (x, x) }
            Some((a, b)) => (if a.trim().is_empty() { 1 } else { num(a)? }, if b.trim().is_empty() { n } else { num(b)? }),
        };
        if a == 0 || a > b || b > n { return Err(format!("Page range '{part}' is outside 1-{n}.")); }
        set.extend(a..=b);
    }
    if set.is_empty() { return Err("Enter pages, e.g. 1-3,5".into()); }
    Ok(set.into_iter().collect())
}

fn keep_pages(input: &str, keep: &[u32]) -> R<Document> {
    let mut doc = open(input, "")?;
    let drop: Vec<u32> = doc.get_pages().keys().copied().filter(|p| !keep.contains(p)).collect();
    doc.delete_pages(&drop);
    doc.prune_objects();
    Ok(doc)
}

pub fn extract(input: &str, spec: &str, output: &str) -> R<()> {
    let n = open(input, "")?.get_pages().len() as u32;
    save(keep_pages(input, &parse_pages(spec, n)?)?, output)
}

pub fn delete(input: &str, spec: &str, output: &str) -> R<()> {
    let n = open(input, "")?.get_pages().len() as u32;
    let gone = parse_pages(spec, n)?;
    let keep: Vec<u32> = (1..=n).filter(|p| !gone.contains(p)).collect();
    if keep.is_empty() { return Err("That would delete every page.".into()); }
    save(keep_pages(input, &keep)?, output)
}

/// Text only: works for text-based PDFs; scanned pages (images) yield nothing.
pub fn pdf_text(input: &str, output: &str) -> R<usize> {
    let doc = open(input, "")?;
    let pages: Vec<u32> = doc.get_pages().keys().copied().collect();
    let mut out = String::new();
    for p in &pages {
        out.push_str(&doc.extract_text(&[*p]).unwrap_or_default());
        out.push_str("\n\n");
    }
    if out.trim().is_empty() { return Err("No text found (is this a scanned PDF?).".into()); }
    std::fs::write(output, out).map_err(e)?;
    Ok(pages.len())
}

/// Each comma-separated item of `spec` becomes one file in `dir`; blank = one file per page.
pub fn split(input: &str, spec: &str, dir: &str) -> R<usize> {
    let n = open(input, "")?.get_pages().len() as u32;
    let groups: Vec<(String, Vec<u32>)> = if spec.trim().is_empty() {
        (1..=n).map(|p| (p.to_string(), vec![p])).collect()
    } else {
        spec.split(',').map(str::trim).filter(|s| !s.is_empty())
            .map(|s| Ok((s.to_string(), parse_pages(s, n)?))).collect::<R<_>>()?
    };
    let stem = Path::new(input).file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or("split".into());
    for (label, pages) in &groups {
        let out = Path::new(dir).join(format!("{stem}_{label}.pdf"));
        save(keep_pages(input, pages)?, out.to_str().ok_or("Bad output path")?)?;
    }
    Ok(groups.len())
}

pub fn rotate(input: &str, angle: i64, spec: &str, output: &str) -> R<()> {
    let mut doc = open(input, "")?;
    let pages = doc.get_pages();
    let sel = if spec.trim().is_empty() { pages.keys().copied().collect() } else { parse_pages(spec, pages.len() as u32)? };
    inherit(&mut doc);
    for p in sel {
        let d = doc.get_dictionary_mut(pages[&p]).map_err(e)?;
        let cur = d.get(b"Rotate").and_then(|o| o.as_i64()).unwrap_or(0);
        d.set("Rotate", (cur + angle).rem_euclid(360));
    }
    save(doc, output)
}

pub fn compress(input: &str, output: &str) -> R<(u64, u64)> {
    let mut doc = open(input, "")?;
    doc.prune_objects();
    doc.delete_zero_length_streams();
    doc.compress();
    save(doc, output)?;
    let size = |p: &str| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    Ok((size(input), size(output)))
}

/// Copy page attributes that may be inherited from parent Pages nodes onto each page itself.
fn inherit(doc: &mut Document) {
    for pid in doc.get_pages().into_values() {
        for key in [&b"Resources"[..], b"MediaBox", b"CropBox", b"Rotate"] {
            let (mut cur, mut found) = (pid, None);
            for _ in 0..64 {
                let Ok(d) = doc.get_dictionary(cur) else { break };
                if let Ok(v) = d.get(key) { found = Some(v.clone()); break }
                match d.get(b"Parent").and_then(|p| p.as_reference()) { Ok(n) => cur = n, Err(_) => break }
            }
            if let (Some(v), Ok(d)) = (found, doc.get_dictionary_mut(pid)) { d.set(key.to_vec(), v); }
        }
    }
}

pub fn merge(inputs: &[String], output: &str) -> R<()> {
    if inputs.len() < 2 { return Err("Add at least two PDFs.".into()); }
    let mut base = open(&inputs[0], "")?;
    let root: ObjectId = base.catalog().and_then(|c| c.get(b"Pages")).and_then(|p| p.as_reference()).map_err(e)?;
    for path in &inputs[1..] {
        let mut d = open(path, "")?;
        inherit(&mut d);
        d.renumber_objects_with(base.max_id + 1);
        let pages: Vec<ObjectId> = d.get_pages().into_values().collect();
        base.max_id = d.max_id;
        base.objects.extend(d.objects);
        for pid in &pages {
            base.get_dictionary_mut(*pid).map_err(e)?.set("Parent", root);
        }
        let pd = base.get_dictionary_mut(root).map_err(e)?;
        let mut kids = pd.get(b"Kids").and_then(|k| k.as_array()).map_err(e)?.clone();
        kids.extend(pages.iter().map(|p| Object::Reference(*p)));
        pd.set("Count", kids.len() as i64);
        pd.set("Kids", kids);
    }
    base.adjust_zero_pages();
    base.prune_objects();
    save(base, output)
}

#[cfg(test)]
mod tests {
    use super::*;
    use lopdf::dictionary;

    fn make(path: &std::path::Path, n: usize) {
        let mut doc = Document::with_version("1.5");
        let pages_id = doc.new_object_id();
        let kids: Vec<Object> = (0..n).map(|_| doc.add_object(dictionary! {
            "Type" => "Page", "Parent" => pages_id, "MediaBox" => vec![0.into(), 0.into(), 200.into(), 200.into()],
        }).into()).collect();
        doc.objects.insert(pages_id, dictionary! {"Type" => "Pages", "Kids" => kids, "Count" => n as i64}.into());
        let cat = doc.add_object(dictionary! {"Type" => "Catalog", "Pages" => pages_id});
        doc.trailer.set("Root", cat);
        doc.save(path).unwrap();
    }
    fn count(p: &str) -> usize { Document::load(p).unwrap().get_pages().len() }

    #[test]
    fn page_specs() {
        assert_eq!(parse_pages("1-3,5,8-", 9).unwrap(), vec![1, 2, 3, 5, 8, 9]);
        assert!(parse_pages("0", 5).is_err() && parse_pages("6", 5).is_err() && parse_pages("3-2", 5).is_err() && parse_pages("", 5).is_err());
    }

    #[test]
    fn all_tools() {
        let dir = std::env::temp_dir().join("pdfu_tools");
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        let p = |n: &str| dir.join(n).to_str().unwrap().to_string();
        make(&dir.join("a.pdf"), 2);
        make(&dir.join("b.pdf"), 3);

        merge(&[p("a.pdf"), p("b.pdf")], &p("m.pdf")).unwrap();
        assert_eq!(count(&p("m.pdf")), 5);

        extract(&p("m.pdf"), "2-3,5", &p("x.pdf")).unwrap();
        assert_eq!(count(&p("x.pdf")), 3);

        std::fs::create_dir_all(dir.join("s")).unwrap();
        assert_eq!(split(&p("m.pdf"), "1-2,5", &p("s")).unwrap(), 2);
        assert_eq!(count(&p("s/m_1-2.pdf")), 2);
        assert_eq!(count(&p("s/m_5.pdf")), 1);

        rotate(&p("a.pdf"), 90, "1", &p("r.pdf")).unwrap();
        let d = Document::load(p("r.pdf")).unwrap();
        let pg = d.get_pages();
        assert_eq!(d.get_dictionary(pg[&1]).unwrap().get(b"Rotate").unwrap().as_i64().unwrap(), 90);
        assert!(d.get_dictionary(pg[&2]).unwrap().get(b"Rotate").is_err());

        delete(&p("m.pdf"), "1,2", &p("d.pdf")).unwrap();
        assert_eq!(count(&p("d.pdf")), 3);
        assert!(delete(&p("a.pdf"), "1-2", &p("d2.pdf")).is_err());

        compress(&p("m.pdf"), &p("c.pdf")).unwrap();
        assert_eq!(count(&p("c.pdf")), 5);

        // image -> pdf -> image roundtrip
        let png = dir.join("i.png");
        image::RgbImage::from_pixel(40, 20, image::Rgb([200, 30, 30])).save(&png).unwrap();
        crate::images::to_pdf(&[png.to_str().unwrap().into()], &p("i.pdf")).unwrap();
        assert_eq!(count(&p("i.pdf")), 1);
        std::fs::create_dir_all(dir.join("o")).unwrap();
        crate::images::convert(&[p("i.png")], "jpg", 10, 80, &p("o")).unwrap();
        assert_eq!(image::open(p("o/i.jpg")).unwrap().width(), 10);

        protect(&p("m.pdf"), "pw", &p("l.pdf")).unwrap();
        assert!(unlock(&p("l.pdf"), "bad", &p("u.pdf")).is_err());
        unlock(&p("l.pdf"), "pw", &p("u.pdf")).unwrap();
        assert_eq!(count(&p("u.pdf")), 5);
    }
}
