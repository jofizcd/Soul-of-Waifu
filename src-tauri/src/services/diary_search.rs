pub(crate) struct Entry {
    pub text: String,
    pub index: usize,
    pub excerpt: bool,
}

fn timestamp(line: &str) -> bool {
    let Some(time) = line
        .trim()
        .strip_prefix("**[")
        .and_then(|s| s.strip_suffix("]**"))
    else {
        return false;
    };
    let Some((h, m)) = time.split_once(':') else {
        return false;
    };
    h.len() == 2
        && m.len() == 2
        && h.parse::<u8>().is_ok_and(|v| v < 24)
        && m.parse::<u8>().is_ok_and(|v| v < 60)
}

pub(crate) fn entries(day: &str, budget: usize) -> Vec<Entry> {
    let day = day.trim_start_matches('\u{feff}').trim();
    let mut bounds = vec![0];
    let mut pos = 0;
    for line in day.split_inclusive('\n') {
        if pos > 0 && timestamp(line) {
            bounds.push(pos);
        }
        pos += line.len();
    }
    bounds.push(day.len());
    let mut result = Vec::new();
    for (index, range) in bounds.windows(2).enumerate() {
        let record = day[range[0]..range[1]].trim();
        let first = record.lines().next().unwrap_or("");
        let (header, body) = if timestamp(first) {
            (format!("{}\n", first.trim()), record[first.len()..].trim())
        } else {
            (String::new(), record)
        };
        if body.is_empty() {
            continue;
        }
        if record.chars().count() <= budget {
            result.push(Entry {
                text: record.to_owned(),
                index,
                excerpt: false,
            });
            continue;
        }
        let cap = budget.saturating_sub(header.chars().count() + 32).min(740);
        let mut start = 0;
        let mut end = 0;
        let mut size = 0;
        let emit = |left: usize, right: usize, out: &mut Vec<Entry>| {
            let text = body[left..right].trim();
            if text.is_empty() {
                return;
            }
            let before = if left > 0 { "[…] " } else { "" };
            let after = if right < body.len() { " […]" } else { "" };
            out.push(Entry {
                text: format!("{header}{before}{text}{after}"),
                index,
                excerpt: true,
            });
        };
        for sentence in body.split_inclusive(['.', '!', '?', '…', '。', '！', '？', '\n']) {
            let n = sentence.chars().count();
            if size + n > cap {
                emit(start, end, &mut result);
                start = end;
                size = 0;
            }
            end += sentence.len();
            if n > cap {
                start = end;
            } else {
                size += n;
            }
        }
        emit(start, end, &mut result);
    }
    result
}
