const make_send_file_widget = ({send_encrypted_data, notify, defer}) => {
  const CHUNK = 50000;  // bytes
  const WINDOW = 10;    // # of chunks to receive before sending an ack

  const sender_div = document.createElement('div');
  sender_div.style.cssText = `display: inline-block;`;

  const receipt_div = document.createElement('div');
  receipt_div.style.cssText = `display: inline-block;`;

  let receipt_buffer = new Uint8Array(0);
  let receipt_progress = 0;
  let receipt_filename = '';
  let highest_ack = 0;

  const handle_file_piece = ({file_total_size, data, index, filename}) => {
    if(index % (CHUNK*WINDOW) === 0)
      send_encrypted_data({type: 'file piece ack', index});
    if(receipt_buffer.length !== file_total_size)
      receipt_buffer = new Uint8Array(file_total_size);
    receipt_filename = filename;
    const binary = decode_binary(data);
    receipt_buffer.set(binary, index);

    // Sanity check:
    if(index !== 0  &&  index + binary.length < receipt_progress)
      notify('Received file pieces out of order');

    receipt_progress = index + binary.length;

    if(receipt_progress < receipt_buffer.length) {
      receipt_div.innerText = `Receiving a file: ${(100*receipt_progress/file_total_size).toFixed(1)}%`;
    } else {
      receipt_div.innerHTML = '';
      make_receive_file_button({parent: receipt_div});
    }
  };

  const handle_file_piece_ack = ({index}) => {
    highest_ack = index;
  };

  const make_send_file_button = ({parent, send_encrypted_data}) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.style.display = 'none';
    input.onchange = async() => {
      let killed = false;
      defer(() => {killed = true;});
      {
        const file = input.files[0];
        const buf = new Uint8Array(await file.arrayBuffer());
        console.log({name: file.name, len: buf.length});

        highest_ack = 0;
        for(let i=0; i<buf.length; i+=CHUNK) {
          if(killed)
            break;

          const subarray = buf.subarray(i, i+CHUNK);
          await send_encrypted_data({
            type: 'file piece',
            filename: file.name,
            file_total_size: buf.length,
            index: i,
            data: encode_binary(subarray),
          });
          console.log('sent chunk ' + (i/CHUNK));

          sender_div.innerText = `Sending a file (${(100*(i+subarray.length)/buf.length).toFixed(1)}%).`;
          const cancel_button = document.createElement('button');
          cancel_button.innerText = 'Cancel sending';
          cancel_button.addEventListener('click', () => {
            killed = true;
            sender_div.innerHTML = '';
            make_send_file_button({parent, send_encrypted_data});
          });
          sender_div.appendChild(cancel_button);

          await sleep(0);

          // Wait if too far ahead:
          while(i > highest_ack + CHUNK*WINDOW*2  &&  !killed)
            await sleep(200);
        }
      }
    };

    const elem = document.createElement('button');
    elem.innerText = 'Send file';
    elem.addEventListener('click', () => {
      input.click();
    });

    elem.append(input);

    parent.appendChild(elem);
  };

  const make_receive_file_button = ({parent}) => {
    const elem = document.createElement('button');
    elem.innerText = 'Save received file';
    elem.addEventListener('click', async() => {
      const blob = new Blob([receipt_buffer], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = receipt_filename;
      a.click();
      URL.revokeObjectURL(url);

  //    const handle = await window.showSaveFilePicker();
  //    const writable = await handle.createWritable();
  //    try {
  //      await writable.write('hello world');
  //    } finally {
  //      await writable.close();
  //    }
    });
    parent.appendChild(elem);
  };

  const send_file_widget = document.createElement('div');
  send_file_widget.style.cssText = `\
    position: absolute;
    left: 200px;
    top: 5px;
    width: 300px;
    height: 30px;
    border: 1px solid black;
  `;

  make_send_file_button({parent: sender_div, send_encrypted_data});
  send_file_widget.appendChild(sender_div);
  send_file_widget.appendChild(receipt_div);

  return {elem: send_file_widget, handle_file_piece, handle_file_piece_ack};
};
