// Only a bounded, raw Amsterdam input. No provider, wallet, or Geth outputs.
use std::io::{self, Read, Write};

fn main() -> io::Result<()> {
    const MAX: u64 = 16 << 20;
    let mut input = Vec::new();
    io::stdin().take(MAX + 1).read_to_end(&mut input)?;
    if input.len() as u64 > MAX || !input.starts_with(&[0x15, 0x01]) {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let output: [u8; 43] = stateless::run(&input, &crypto::HostCrypto);
    io::stdout().write_all(&output)
}
