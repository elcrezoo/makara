import { describe, expect, it } from 'vitest'
import { CHAT_PAGE, youtubeId } from '../../src/live/chat'
import { alertOf, channelName, parseIrc, piecesOf } from '../../src/live/twitch'

const irc = (s: string) => parseIrc(s)!
describe('sohbet', () => {
  it('Twitch satırını çözer', () => {
    expect(irc('@color=#FF0000;display-name=Ay\\sşe;emotes= :ayse!a@b PRIVMSG #k :merhaba : dünya')).toMatchObject({ command: 'PRIVMSG', from: 'ayse', text: 'merhaba : dünya', tags: { 'display-name': 'Ay şe', color: '#FF0000' } })
    expect(irc('PING :tmi.twitch.tv')).toMatchObject({ command: 'PING', text: 'tmi.twitch.tv' })
  })
  it('emojileri doğru yere koyar, çok baytlı harfleri kaydırmaz', () => {
    expect(piecesOf('😀 Kappa selam Kappa', '25:2-6,14-18')).toEqual([
      { text: '😀 ' }, { emote: expect.stringContaining('/25/'), text: 'Kappa' }, { text: ' selam ' }, { emote: expect.stringContaining('/25/'), text: 'Kappa' },
    ])
  })
  it('abonelik, bit ve baskını bildirime çevirir, sıradan mesajı çevirmez', () => {
    expect(alertOf(irc('@msg-id=raid;msg-param-displayName=Mert;msg-param-viewerCount=42 :tmi USERNOTICE #k'))).toMatchObject({ name: 'Mert', text: '42 izleyiciyle baskın yaptı' })
    expect(alertOf(irc('@bits=100;display-name=Ece :e!e@e PRIVMSG #k :cheer100'))).toMatchObject({ name: 'Ece', text: '100 bit gönderdi' })
    expect(alertOf(irc('@display-name=Ece :e!e@e PRIVMSG #k :selam'))).toBeNull()
  })
  it('bağlantıdan kanalı ve yayını bulur', () => {
    expect(channelName(' https://www.twitch.tv/Deneme_1?x=1 ')).toBe('deneme_1')
    expect(CHAT_PAGE.kick('@Kanal')).toBe('https://kick.com/popout/kanal/chat')
    for (const u of ['https://www.youtube.com/watch?v=abcdefghij1&t=2', 'https://youtu.be/abcdefghij1', 'https://youtube.com/live/abcdefghij1?feature=share', 'https://studio.youtube.com/video/abcdefghij1/livestreaming', 'abcdefghij1']) expect(youtubeId(u)).toBe('abcdefghij1')
    expect(CHAT_PAGE.youtube('merhaba')).toBe('')
  })
})
