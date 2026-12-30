# Attacks a server on port 8080 of the same network namespace, and reports what held.
# docker run -i --rm --network container:NAME --pid container:NAME --ulimit nofile=4096 debian:trixie-slim perl - < deploy/attack.pl
# Keep it inside Docker: through a Mac's published port, this many connections can break the link to every container.
use strict; use IO::Socket::INET; use IO::Select; $|=1; $SIG{PIPE}='IGNORE';
sub conn { my $s=IO::Socket::INET->new(PeerAddr=>'127.0.0.1',PeerPort=>8080,Timeout=>3); $s->blocking(0) if $s; $s }
sub mem { open my $f,'<','/proc/1/status' or return '?'; my ($m)=grep /VmRSS/,<$f>; $m=~s/\s+/ /g; $m }
sub take { my ($s,$wait)=@_; my $b=''; my $sel=IO::Select->new($s); while($sel->can_read($wait)){ my $n=sysread($s,my $x,65536); last if !$n; $b.=$x } $b }
sub closed { my $s=shift; my $n=sysread($s,my $x,65536); defined $n && $n==0 || (!defined $n && !$!{EAGAIN}) }
sub well { my $s=conn(); syswrite $s,"GET /health HTTP/1.1\r\nHost: x\r\n\r\n"; take($s,2)=~/ 200 OK.*ok$/s ? 'well':'NOT WELL' }
my $up="GET /play HTTP/1.1\r\nHost: x\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n";
sub frame { pack('C*',0x82,0x80+@_,0,0,0,0,@_) }
print "start",mem(),well(),"\n";
my @r=map { my $s=conn(); syswrite $s,$up; $s } 1..260; sleep 1; syswrite $_,frame(1) for @r; sleep 1;
my ($made,$busy)=(0,0); for(@r){ my $b=take($_,0.01); $b=~s/^.*?\r\n\r\n//s; my @b=unpack 'C*',$b; $made++ if $b[2]==1; $busy++ if $b[2]==2&&$b[3]==5 } print "rooms $made, told busy $busy\n";
my @m=map { conn() } 1..1300; sleep 2; my $open=grep { $_ && !closed($_) } @r,@m; print "held open $open",mem(),"\n";
close $_ for grep {$_} @r,@m; sleep 1; print "they left",mem(),well(),"\n";
my @n=map { my $s=conn(); my $j=join '',map chr(rand 256),1..300; syswrite $s,($_%2?$up.$j:$j) if $s; $s } 1..600; sleep 1; close $_ for grep {$_} @n; print "random bytes",mem(),well(),"\n";
my @f=map { my $s=conn(); syswrite $s,$up; $s } 1..50; sleep 1; my $sent=0; my $t=time; while(time-$t<8){ for(@f){ my $n=syswrite $_,frame(4)x2000; $sent+=$n if $n } select undef,undef,undef,0.01 } my $cut=grep { closed($_) || closed($_) } @f; print "floods cut $cut of 50 after ",int($sent/1e6)," MB",mem(),well(),"\n";
