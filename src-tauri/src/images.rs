use image::{codecs::jpeg::JpegEncoder, imageops::FilterType, DynamicImage, GenericImageView};
use lopdf::content::{Content, Operation};
use lopdf::{dictionary, Document, Object, Stream};
use std::path::Path;

type R<T> = Result<T, String>;
fn e<E: std::fmt::Display>(x: E) -> String { x.to_string() }

fn load(p: &str) -> R<DynamicImage> {
    image::open(p).map_err(|err| format!("{}: {err}", Path::new(p).file_name().unwrap_or_default().to_string_lossy()))
}

/// Convert / resize / recompress every file into `dir`. format: keep|png|jpg|webp|gif|bmp|tiff; max: longest side in px (0 = no resize).
pub fn convert(files: &[String], format: &str, max: u32, quality: u8, dir: &str) -> R<usize> {
    for f in files {
        let mut img = load(f)?;
        let (w, h) = img.dimensions();
        if max > 0 && w.max(h) > max { img = img.resize(max, max, FilterType::Lanczos3); }
        let p = Path::new(f);
        let src_ext = p.extension().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
        let ext = match format { "keep" => if src_ext == "jpeg" { "jpg".to_string() } else { src_ext }, x => x.to_string() };
        let stem = p.file_stem().map(|s| s.to_string_lossy().into_owned()).unwrap_or("image".into());
        let mut out = Path::new(dir).join(format!("{stem}.{ext}"));
        if out == p { out = Path::new(dir).join(format!("{stem}_converted.{ext}")); }
        if ext == "jpg" {
            let rgb = img.to_rgb8(); // JPEG has no alpha
            let mut file = std::fs::File::create(&out).map_err(e)?;
            JpegEncoder::new_with_quality(&mut file, quality.clamp(1, 100)).encode_image(&rgb).map_err(e)?;
        } else {
            img.save(&out).map_err(e)?;
        }
    }
    Ok(files.len())
}

/// One page per image, page sized to the image at 96 dpi (px * 0.75 pt). Images are re-encoded as JPEG q90.
pub fn to_pdf(files: &[String], output: &str) -> R<()> {
    let mut doc = Document::with_version("1.5");
    let pages_id = doc.new_object_id();
    let mut kids: Vec<Object> = vec![];
    for f in files {
        let rgb = load(f)?.to_rgb8();
        let (w, h) = rgb.dimensions();
        let mut jpg = vec![];
        JpegEncoder::new_with_quality(&mut jpg, 90).encode_image(&rgb).map_err(e)?;
        let img_id = doc.add_object(Stream::new(dictionary! {
            "Type" => "XObject", "Subtype" => "Image", "Width" => w as i64, "Height" => h as i64,
            "ColorSpace" => "DeviceRGB", "BitsPerComponent" => 8, "Filter" => "DCTDecode",
        }, jpg));
        let (pw, ph) = (w as f32 * 0.75, h as f32 * 0.75);
        let content = Content { operations: vec![
            Operation::new("q", vec![]),
            Operation::new("cm", vec![pw.into(), 0.into(), 0.into(), ph.into(), 0.into(), 0.into()]),
            Operation::new("Do", vec!["Im0".into()]),
            Operation::new("Q", vec![]),
        ]};
        let cid = doc.add_object(Stream::new(dictionary! {}, content.encode().map_err(e)?));
        kids.push(doc.add_object(dictionary! {
            "Type" => "Page", "Parent" => pages_id, "Contents" => cid,
            "MediaBox" => vec![0.into(), 0.into(), pw.into(), ph.into()],
            "Resources" => dictionary! { "XObject" => dictionary! { "Im0" => img_id } },
        }).into());
    }
    let n = kids.len() as i64;
    doc.objects.insert(pages_id, dictionary! { "Type" => "Pages", "Kids" => kids, "Count" => n }.into());
    let cat = doc.add_object(dictionary! { "Type" => "Catalog", "Pages" => pages_id });
    doc.trailer.set("Root", cat);
    doc.save(output).map_err(e)?;
    Ok(())
}
