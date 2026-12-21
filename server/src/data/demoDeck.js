// Seed deck for "Try the demo" guest accounts (see POST /api/auth/demo).
module.exports = {
  name: 'Computer Networks',
  description: 'Core networking concepts: a sample deck for the demo account',
  cards: [
    {
      front: 'What are the seven layers of the OSI model, bottom to top?',
      back: 'Physical, Data Link, Network, Transport, Session, Presentation, Application',
      tags: ['osi', 'basics'],
    },
    {
      front: 'TCP vs UDP: what is the main difference?',
      back: 'TCP is connection-oriented and reliable (ordered, acknowledged, retransmitted); UDP is connectionless and best-effort, with lower overhead',
      tags: ['transport'],
    },
    {
      front: 'What are the three steps of the TCP handshake?',
      back: 'SYN from the client, SYN-ACK from the server, ACK from the client',
      tags: ['transport', 'tcp'],
    },
    {
      front: 'What does DNS do?',
      back: 'Translates domain names (example.com) into IP addresses, using a hierarchy of root, TLD and authoritative name servers',
      tags: ['application'],
    },
    {
      front: 'What is ARP used for?',
      back: 'Finding the MAC address that belongs to an IPv4 address on the local network',
      tags: ['link'],
    },
    {
      front: 'How many usable host addresses does a /26 IPv4 subnet have?',
      back: '62: 2^(32-26) = 64 addresses, minus the network and broadcast addresses',
      tags: ['ip', 'subnetting'],
    },
    {
      front: 'What does NAT do?',
      back: 'Rewrites private source addresses to a public one (and back) so many devices can share one public IP',
      tags: ['ip'],
    },
    {
      front: 'What do HTTP status classes 2xx, 3xx, 4xx and 5xx mean?',
      back: '2xx success, 3xx redirection, 4xx client error, 5xx server error',
      tags: ['application', 'http'],
    },
    {
      front: 'What does TLS provide?',
      back: 'Encryption, integrity and server authentication (via certificates) for data in transit, e.g. HTTPS',
      tags: ['security'],
    },
    {
      front: 'OSPF vs BGP: where is each used?',
      back: 'OSPF is a link-state protocol for routing inside one network (interior); BGP is a path-vector protocol for routing between networks (the internet)',
      tags: ['routing'],
    },
    {
      front: 'MAC address vs IP address?',
      back: 'A MAC address identifies a network interface on the local link (layer 2); an IP address identifies a host across networks (layer 3) and can change',
      tags: ['link', 'ip'],
    },
    {
      front: 'What is the TCP congestion window?',
      back: 'The sender-side limit on unacknowledged data in flight; it grows with slow start and congestion avoidance and shrinks on packet loss',
      tags: ['transport', 'tcp'],
    },
  ],
};
